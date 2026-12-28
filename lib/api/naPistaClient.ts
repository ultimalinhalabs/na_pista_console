"use client";

import { getSupabaseClient } from "../supabase/client";
import { ApiError, notifySessionExpired, parseErrorResponse } from "./errors";

const BASE = process.env.NEXT_PUBLIC_NA_PISTA_API_URL;

const RETRYABLE_GET_STATUSES = new Set([500, 502, 503, 504]);
const GET_RETRY_DELAYS_MS = [350, 800];

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
 * entitlement) is the only real gate (F20 brief §2/§22). A 401 here means
 * the session itself is invalid/expired; callers should sign the user out.
 * Idempotent GET requests automatically retry up to twice on transient 5xx/network glitches.
 */
async function requestNaPista(method: string, path: string, body?: unknown): Promise<{ data: unknown; pagination?: Pagination }> {
  const supabase = getSupabaseClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    notifySessionExpired();
    throw new ApiError(401, "UNAUTHORIZED", "No active session", null);
  }

  const res = await fetchWithSafeGetRetry(`${BASE}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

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
