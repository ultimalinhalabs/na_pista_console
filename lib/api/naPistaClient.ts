"use client";

import { getSupabaseClient } from "../supabase/client";
import { ApiError, notifySessionExpired, parseErrorResponse } from "./errors";

const BASE = process.env.NEXT_PUBLIC_NA_PISTA_API_URL;

const RETRYABLE_GET_STATUSES = new Set([500, 502, 503, 504]);
const GET_RETRY_DELAYS_MS = [350, 800];
const PROACTIVE_REFRESH_SKEW_MS = 60_000;

let refreshInFlight: Promise<string | null> | null = null;

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTokenExpiringSoon(expiresAtSec: number | undefined): boolean {
  if (!expiresAtSec) return false;
  return expiresAtSec * 1000 <= Date.now() + PROACTIVE_REFRESH_SKEW_MS;
}

/**
 * Single-flight Supabase access-token resolver.
 * Browsers throttle background tab timers, so returning to an open Console tab after >1h
 * often yields an expired access_token from `getSession()` even though the refresh_token is valid.
 * Deduplicating `refreshSession()` ensures concurrent requests never race refresh-token rotation.
 */
export async function getFreshAccessToken(forceRefresh = false): Promise<string | null> {
  const supabase = getSupabaseClient();

  if (!forceRefresh) {
    const { data } = await supabase.auth.getSession();
    const session = data.session;
    if (!session?.access_token) return null;
    if (!isTokenExpiringSoon(session.expires_at)) {
      return session.access_token;
    }
  }

  if (!refreshInFlight) {
    refreshInFlight = supabase.auth
      .refreshSession()
      .then(({ data, error }) => {
        if (error || !data.session?.access_token) return null;
        return data.session.access_token;
      })
      .catch(() => null)
      .finally(() => {
        refreshInFlight = null;
      });
  }

  return refreshInFlight;
}

async function fetchWithSafeGetRetry(url: string, init: RequestInit): Promise<Response> {
  const isGet = (init.method ?? "GET").toUpperCase() === "GET";
  const maxAttempts = isGet ? GET_RETRY_DELAYS_MS.length + 1 : 1;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(url, init);
      if (isGet && RETRYABLE_GET_STATUSES.has(res.status) && attempt < maxAttempts - 1) {
        await waitMs(GET_RETRY_DELAYS_MS[attempt]!);
        continue;
      }
      return res;
    } catch (error) {
      if (isGet && error instanceof TypeError && attempt < maxAttempts - 1) {
        await waitMs(GET_RETRY_DELAYS_MS[attempt]!);
        continue;
      }
      throw error;
    }
  }
  throw new TypeError("Failed to fetch");
}

/**
 * Every call carries the caller's own Supabase session token — this UI
 * never invents authorization, never decides what a user may do; Na
 * Pista's own server-side pipeline (auth -> tenant -> permission ->
 * entitlement) is the only real gate (F20 brief §2/§22).
 * If a token expired in a backgrounded tab, we silently refresh once before
 * concluding the session is gone; idempotent GETs also retry transient 5xx glitches.
 */
async function requestNaPista(method: string, path: string, body?: unknown): Promise<{ data: unknown; pagination?: Pagination }> {
  const token = await getFreshAccessToken(false);
  if (!token) {
    notifySessionExpired();
    throw new ApiError(401, "UNAUTHORIZED", "No active session", null);
  }

  const sendWithToken = (accessToken: string) =>
    fetchWithSafeGetRetry(`${BASE}${path}`, {
      method,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${accessToken}`,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  let res = await sendWithToken(token);

  if (res.status === 401) {
    const refreshedToken = await getFreshAccessToken(true);
    if (refreshedToken && refreshedToken !== token) {
      res = await sendWithToken(refreshedToken);
    }
  }

  if (!res.ok) {
    const error = await parseErrorResponse(res);
    if (res.status === 401) notifySessionExpired();
    throw error;
  }
  return res.json();
}

export const NA_PISTA_API_URL = BASE ?? "";

export async function callNaPista<T>(method: string, path: string, body?: unknown): Promise<T> {
  const json = await requestNaPista(method, path, body);
  return json.data as T;
}

/** Unauthenticated public Na Pista endpoint (e.g. GET /v1/plans). */
export async function callNaPistaPublic<T>(method: string, path: string): Promise<T> {
  const res = await fetchWithSafeGetRetry(`${BASE}${path}`, {
    method,
    headers: { accept: "application/json" },
  });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  const json = await res.json();
  return json.data as T;
}

/** Na Pista API pagination (ADR-051) — present on every paginated list response. */
export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** A paginated list: the rows of one page plus the server's tenant-scoped totals. */
export interface PageResult<T> {
  data: T[];
  pagination: Pagination;
}

export async function callNaPistaPage<T>(path: string): Promise<PageResult<T>> {
  const json = await requestNaPista("GET", path);
  return { data: json.data as T[], pagination: json.pagination as Pagination };
}
