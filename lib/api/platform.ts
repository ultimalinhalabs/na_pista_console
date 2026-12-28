import type { BusinessModel } from "../businessModel";
import { callNaPista } from "./naPistaClient";

/**
 * Standalone Na Pista control-plane API wrappers (ADR-075..079).
 * Every request talks directly to Na Pista API (`/v1/*`) — zero UL Platform dependency.
 */

export const NA_PISTA_APPLICATION = "NA_PISTA";

export interface ApiKey {
  id: string;
  organizationId: string;
  name: string;
  status: "ACTIVE" | "REVOKED";
  createdAt: string;
  updatedAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  scopes: string[];
}

/** Returned by create ONLY — `token` exists in this one response and is never retrievable again. */
export interface CreatedApiKey extends ApiKey {
  token: string;
}

export interface ServiceScope {
  key: string;
  description: string;
}

export interface OrganizationMember {
  membershipId: string;
  userId: string;
  userEmail: string | null;
  fullName?: string | null;
  roleKey: "OWNER" | "ADMIN" | "MANAGER" | "STAFF";
  status: "active" | "invited" | "suspended";
  createdAt: string;
}

export interface OrganizationInvitation {
  id: string;
  organizationId: string;
  organizationName?: string;
  email: string;
  roleKey: "OWNER" | "ADMIN" | "MANAGER" | "STAFF";
  status: "pending" | "accepted" | "declined" | "revoked" | "expired";
  invitedByUserId: string | null;
  expiresAt: string;
  respondedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  businessModel?: BusinessModel;
  status: "ACTIVE" | "SUSPENDED" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
}

export interface MeterUsage {
  meterKey: string;
  quantity: number;
}

export interface UsageSummary {
  organizationId: string;
  meters: MeterUsage[];
}

// ---- credentials (`npk_` local API keys) ----
export function listApiKeys(organizationId: string) {
  return callNaPista<ApiKey[]>("GET", `/organizations/${organizationId}/api-keys`);
}
export function createApiKey(organizationId: string, input: { name: string; scopes: string[]; expiresAt?: string }) {
  return callNaPista<CreatedApiKey>("POST", `/organizations/${organizationId}/api-keys`, input);
}
export function revokeApiKey(organizationId: string, keyId: string) {
  return callNaPista<ApiKey>("POST", `/organizations/${organizationId}/api-keys/${keyId}/revoke`);
}

// ---- scopes ----
export async function listApplicationScopes(): Promise<{ application: { key: string; name: string }; scopes: ServiceScope[] }> {
  const scopes = await callNaPista<ServiceScope[]>("GET", "/service-scopes");
  return { application: { key: NA_PISTA_APPLICATION, name: "Na Pista" }, scopes };
}

// ---- organization & team ----
export function createOrganization(input: { name: string; slug?: string; businessModel?: BusinessModel }) {
  return callNaPista<Organization>("POST", "/organizations", input);
}
export function getOrganization(organizationId: string) {
  return callNaPista<Organization>("GET", `/organizations/${organizationId}`);
}
export function updateOrganization(organizationId: string, input: { name?: string; businessModel?: BusinessModel }) {
  return callNaPista<Organization>("PATCH", `/organizations/${organizationId}`, input);
}
export function listMembers(organizationId: string) {
  return callNaPista<OrganizationMember[]>("GET", `/organizations/${organizationId}/memberships`);
}
export function updateMember(organizationId: string, membershipId: string, input: { roleKey?: string; status?: "active" | "suspended" | "ACTIVE" | "SUSPENDED" }) {
  const payload = {
    ...(input.roleKey !== undefined ? { roleKey: input.roleKey } : {}),
    ...(input.status !== undefined ? { status: input.status.toUpperCase() } : {}),
  };
  return callNaPista<OrganizationMember>("PATCH", `/organizations/${organizationId}/memberships/${membershipId}`, payload);
}
export function removeMember(organizationId: string, membershipId: string) {
  return callNaPista<{ removed: true }>("DELETE", `/organizations/${organizationId}/memberships/${membershipId}`);
}

// ---- invitations (organization + self-service acceptance inside Na Pista) ----
export function listInvitations(organizationId: string) {
  return callNaPista<OrganizationInvitation[]>("GET", `/organizations/${organizationId}/invitations`);
}
export function createInvitation(organizationId: string, input: { email: string; roleKey: string }) {
  return callNaPista<OrganizationInvitation>("POST", `/organizations/${organizationId}/invitations`, input);
}
export function revokeInvitation(organizationId: string, invitationId: string) {
  return callNaPista<OrganizationInvitation>("POST", `/organizations/${organizationId}/invitations/${invitationId}/revoke`);
}
export function listMyInvitations() {
  return callNaPista<OrganizationInvitation[]>("GET", "/me/invitations");
}
export function acceptMyInvitation(invitationId: string) {
  return callNaPista<OrganizationInvitation>("POST", `/me/invitations/${invitationId}/accept`);
}
export function declineMyInvitation(invitationId: string) {
  return callNaPista<OrganizationInvitation>("POST", `/me/invitations/${invitationId}/decline`);
}

// ---- local usage ----
export async function getApiRequestUsage(organizationId: string): Promise<MeterUsage> {
  const summary = await callNaPista<UsageSummary>("GET", `/organizations/${organizationId}/usage`);
  const found = summary.meters.find((m) => m.meterKey === "api_requests");
  return { meterKey: "api_requests", quantity: found?.quantity ?? 0 };
}
