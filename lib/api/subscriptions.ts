import { callNaPista, callNaPistaPublic } from "./naPistaClient";

export interface PlanEntitlement {
  key: string;
  valueType: "BOOLEAN" | "LIMIT";
  value: boolean | number;
}

export interface Plan {
  id: string;
  key: string;
  name: string;
  description: string | null;
  status: "ACTIVE" | "ARCHIVED";
  isPublic: boolean;
  currency: string | null;
  priceMinor: number | null;
  billingPeriodDays: number | null;
  trialDays: number;
  entitlements: PlanEntitlement[];
  createdAt: string;
  updatedAt: string;
}

export type SubscriptionStatus = "PENDING" | "TRIALING" | "ACTIVE" | "PAST_DUE" | "SUSPENDED" | "CANCELED" | "EXPIRED";

export interface Subscription {
  id: string;
  organizationId: string;
  planId: string;
  planKey: string;
  planName: string;
  status: SubscriptionStatus;
  entitlementSnapshot: PlanEntitlement[] | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  trialEndsAt: string | null;
  canceledAt: string | null;
  suspendedAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EffectiveEntitlements {
  application: { key: string; name: string };
  access?: { effective: boolean; reason: string | null };
  subscription: { id: string; status: string; planKey: string } | null;
  entitlements: Array<{ key: string; value: unknown }>;
}

export function listPublicPlans() {
  return callNaPistaPublic<Plan[]>("GET", "/plans");
}

export function getOrganizationSubscription(organizationId: string) {
  return callNaPista<Subscription | null>("GET", `/organizations/${organizationId}/subscription`);
}

export function selectOrganizationSubscription(organizationId: string, planKey: string) {
  return callNaPista<Subscription>("POST", `/organizations/${organizationId}/subscription`, { planKey });
}

export function cancelOrganizationSubscription(organizationId: string, reason?: string) {
  return callNaPista<Subscription>("POST", `/organizations/${organizationId}/subscription/cancel`, reason ? { reason } : {});
}

export function getOrganizationEntitlements(organizationId: string) {
  return callNaPista<EffectiveEntitlements>("GET", `/organizations/${organizationId}/entitlements`);
}
