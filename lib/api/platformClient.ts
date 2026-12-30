"use client";

import type { BusinessModel } from "../businessModel";
import { callNaPista, getFreshAccessToken, NA_PISTA_API_URL } from "./naPistaClient";

/**
 * Standalone Na Pista identity & control-plane client (ADR-075/076).
 * Resolves identity and organization control-plane resources directly from the
 * Na Pista API (`/v1/me`, `/v1/organizations`, etc.) — ZERO calls to UL Platform.
 */

export interface PlatformMembership {
  membershipId: string;
  organizationId: string;
  organizationName: string;
  roleKey: "OWNER" | "ADMIN" | "MANAGER" | "STAFF";
  status: "active" | "invited" | "suspended";
  organization?: {
    id: string;
    name: string;
    slug: string;
    businessModel?: BusinessModel;
    status: "active" | "suspended";
  };
}

export interface PlatformIdentity {
  userId: string;
  email?: string;
  fullName?: string | null;
  status?: "active" | "disabled";
  emailVerified?: boolean;
  isPlatformAdmin?: boolean;
  memberships: PlatformMembership[];
}

export async function fetchPlatformIdentity(): Promise<PlatformIdentity | null> {
  const token = await getFreshAccessToken(false);
  if (!token) return null;

  let res = await fetch(`${NA_PISTA_API_URL}/me`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    const refreshed = await getFreshAccessToken(true);
    if (refreshed && refreshed !== token) {
      res = await fetch(`${NA_PISTA_API_URL}/me`, {
        headers: { authorization: `Bearer ${refreshed}` },
      });
    }
  }
  if (!res.ok) return null;
  const json = await res.json();
  return json.data as PlatformIdentity;
}

export function callPlatform<T>(method: string, path: string, body?: unknown): Promise<T> {
  return callNaPista<T>(method, path, body);
}

export const PLATFORM_API_URL = NA_PISTA_API_URL;
