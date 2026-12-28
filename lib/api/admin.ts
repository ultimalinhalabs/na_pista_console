import type { BusinessModel } from "../businessModel";
import { callNaPista } from "./naPistaClient";
import type { GpoAddonPlan, OwnGpoIntegration } from "./payments";
import type { Organization } from "./platform";
import type { Plan, PlanEntitlement, Subscription, SubscriptionStatus } from "./subscriptions";
import type { OrganizationModules } from "./types";

export interface AdminEntitlementDefinition {
  key: string;
  valueType: "BOOLEAN" | "LIMIT";
  requires: string[];
  description: string;
}

export interface AdminOrganizationSummary {
  id: string;
  name: string;
  slug: string;
  businessModel?: BusinessModel;
  status: "ACTIVE" | "SUSPENDED" | "ARCHIVED";
  activeMemberCount: number;
  subscription: {
    id: string;
    planId: string;
    planKey: string;
    planName: string;
    status: SubscriptionStatus;
    currentPeriodEnd: string | null;
    trialEndsAt: string | null;
  } | null;
  modules: OrganizationModules;
  createdAt: string;
  updatedAt: string;
}

export function listAdminEntitlementDefinitions() {
  return callNaPista<AdminEntitlementDefinition[]>("GET", "/admin/entitlement-definitions");
}

export function listAdminPlans() {
  return callNaPista<Plan[]>("GET", "/admin/plans");
}

export function createAdminPlan(input: {
  key: string;
  name: string;
  description?: string | null;
  isPublic: boolean;
  currency?: string | null;
  priceMinor?: number | null;
  billingPeriodDays?: number | null;
  trialDays: number;
  entitlements: PlanEntitlement[];
}) {
  return callNaPista<Plan>("POST", "/admin/plans", input);
}

export function updateAdminPlan(
  planId: string,
  input: {
    name?: string;
    description?: string | null;
    status?: "ACTIVE" | "ARCHIVED";
    isPublic?: boolean;
    currency?: string | null;
    priceMinor?: number | null;
    billingPeriodDays?: number | null;
    trialDays?: number;
    entitlements?: PlanEntitlement[];
  },
) {
  return callNaPista<Plan>("PATCH", `/admin/plans/${planId}`, input);
}

export function listAdminOrganizations() {
  return callNaPista<AdminOrganizationSummary[]>("GET", "/admin/organizations");
}

export function transitionAdminSubscription(
  organizationId: string,
  input: { toStatus: SubscriptionStatus; planKey?: string; periodDays?: number; reason?: string },
) {
  return callNaPista<Subscription>("POST", `/admin/organizations/${organizationId}/subscription/transition`, input);
}

export function updateAdminOrganizationStatus(
  organizationId: string,
  input: { status: "ACTIVE" | "SUSPENDED" | "ARCHIVED"; reason?: string },
) {
  return callNaPista<Organization>("PATCH", `/admin/organizations/${organizationId}/status`, input);
}

export interface AdminPaymentsOverview {
  gatewayConfigured: boolean;
  settledByPurpose: Array<{
    domain: "PLATFORM_BILLING" | "COMMERCE_ORDER";
    purpose: "SUBSCRIPTION_PLAN" | "GPO_ADDON" | "STOREFRONT_ORDER";
    count: number;
    totalAmount: string;
  }>;
  activeGpoOrganizationsByTier: Array<{
    gpoPlanKey: string;
    activeCount: number;
  }>;
  commerceLedgerTotals: {
    totalGross: string;
    totalPlatformFees: string;
    totalMerchantNet: string;
  };
}

export function listAdminGpoPlans() {
  return callNaPista<GpoAddonPlan[]>("GET", "/admin/gpo-plans");
}

export function updateAdminGpoPlan(
  planId: string,
  input: {
    name?: string;
    description?: string | null;
    monthlyPriceMinor?: number;
    commissionRateBps?: number;
    billingPeriodDays?: number | null;
    status?: "ACTIVE" | "ARCHIVED";
    position?: number;
  },
) {
  return callNaPista<GpoAddonPlan>("PATCH", `/admin/gpo-plans/${planId}`, input);
}

export function getAdminPaymentsOverview() {
  return callNaPista<AdminPaymentsOverview>("GET", "/admin/payments/overview");
}

export function listAdminOwnGpoIntegrations() {
  return callNaPista<OwnGpoIntegration[]>("GET", "/admin/own-gpo-integrations");
}

export function activateAdminOwnGpoIntegration(
  integrationId: string,
  input: {
    frameToken: string;
    callbackSecret: string;
    purchaseTokenUrl?: string;
    webframeUrl?: string;
    callbackUrl?: string;
  },
) {
  return callNaPista<OwnGpoIntegration>("POST", `/admin/own-gpo-integrations/${integrationId}/activate`, input);
}

export function expireAdminOwnGpoIntegration(integrationId: string, reason: string) {
  return callNaPista<OwnGpoIntegration>("POST", `/admin/own-gpo-integrations/${integrationId}/expire`, { reason });
}
