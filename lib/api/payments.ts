import { callNaPista, callNaPistaPublic } from "./naPistaClient";

export interface GpoAddonPlan {
  id: string;
  key: string;
  name: string;
  description: string | null;
  monthlyPriceMinor: number;
  monthlyPriceFormatted: string;
  currency: string;
  billingPeriodDays: number | null;
  billingModel: "MONTHLY" | "ONE_TIME_INTEGRATION";
  commissionRateBps: number;
  commissionPercent: number;
  status: "ACTIVE" | "ARCHIVED";
  position: number;
}

export type OwnGpoIntegrationStatus =
  | "AWAITING_PAYMENT"
  | "IN_PROGRESS"
  | "ACTIVE"
  | "EXPIRED_NO_REFUND"
  | "SUSPENDED";

export interface OwnGpoIntegration {
  id: string;
  organizationId: string;
  organizationName?: string;
  organizationSlug?: string;
  paymentIntentId: string | null;
  status: OwnGpoIntegrationStatus;
  feeAmount: string;
  currency: string;
  hasEmisAuthorizationConfirmed: boolean;
  nonRefundableTermsAccepted: boolean;
  termsAcceptedAt: string | null;
  termsVersion: string;
  emisEntityReference: string | null;
  technicalContactName: string | null;
  technicalContactPhone: string | null;
  technicalContactEmail: string | null;
  paidAt: string | null;
  slaDeadlineAt: string | null;
  slaDaysRemaining: number | null;
  isSlaOverdue: boolean;
  activatedAt: string | null;
  expiredAt: string | null;
  failureReason: string | null;
  credentialsConfigured: boolean;
  callbackEndpointPath: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubscribeOwnGpoOptions {
  confirmEmisAuthorization?: boolean;
  acceptNonRefundableSlaTerms?: boolean;
  emisEntityReference?: string | null;
  technicalContactName?: string | null;
  technicalContactPhone?: string | null;
  technicalContactEmail?: string | null;
}

export interface OrganizationGpoSubscription {
  id: string;
  organizationId: string;
  gpoPlanId: string;
  gpoPlanKey: string;
  gpoPlanName: string;
  commissionRateBps: number;
  commissionPercent: number;
  monthlyPriceMinor: number;
  monthlyPriceFormatted: string;
  currency: string;
  status: "PENDING_PAYMENT" | "ACTIVE" | "PAST_DUE" | "CANCELED";
  isCurrentlyActive: boolean;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  activatedAt: string | null;
  canceledAt: string | null;
  updatedAt: string;
}

export interface PaymentIntent {
  id: string;
  organizationId: string;
  domain: "PLATFORM_BILLING" | "COMMERCE_ORDER";
  purpose: "SUBSCRIPTION_PLAN" | "GPO_ADDON" | "STOREFRONT_ORDER";
  targetId: string;
  provider: "EMIS_GPO";
  saleReference: string;
  currency: string;
  amount: string;
  commissionRateBps: number;
  platformFeeAmount: string;
  merchantNetAmount: string;
  status: "CREATED" | "AWAITING_PAYMENT" | "PAID" | "FAILED" | "EXPIRED" | "CANCELED";
  externalTransactionId: string | null;
  metadata: Record<string, unknown>;
  paidAt: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface PaymentSession {
  provider: "EMIS_GPO";
  purchaseTokenId: string;
  iframeUrl: string;
  expiresAt: string;
  timeToLiveSeconds: number;
  allowedPostMessageOrigins: string[];
  minFrameWidth: number;
  minFrameHeight: number;
}

export interface OrganizationGpoOverview {
  gatewayConfigured: boolean;
  provider: "EMIS_GPO";
  subscription: OrganizationGpoSubscription | null;
  ownGpoIntegration: OwnGpoIntegration | null;
  plans: GpoAddonPlan[];
  ledgerSummary: {
    currency: string;
    paidOrdersCount: number;
    totalGross: string;
    totalPlatformFees: string;
    totalMerchantNet: string;
    pendingPayoutNet: string;
    settledPayoutNet: string;
  };
}

export interface SubscribeGpoResult {
  mode: "ACTIVATED_IMMEDIATELY" | "PAYMENT_REQUIRED";
  subscription: OrganizationGpoSubscription | null;
  ownGpoIntegration?: OwnGpoIntegration | null;
  paymentIntent: PaymentIntent | null;
  session: PaymentSession | null;
}

export interface StartSubscriptionPaymentResult {
  paymentIntent: PaymentIntent;
  session: PaymentSession;
}

export interface MerchantLedgerEntry {
  id: string;
  orderId: string;
  orderPublicId: string | null;
  paymentTransactionId: string;
  gpoPlanKey: string;
  currency: string;
  grossAmount: string;
  commissionRateBps: number;
  commissionPercent: number;
  platformFeeAmount: string;
  merchantNetAmount: string;
  payoutStatus: "PENDING_PAYOUT" | "SETTLED_TO_MERCHANT" | "HELD";
  settledToMerchantAt: string | null;
  createdAt: string;
}

export function listPublicGpoPlans() {
  return callNaPistaPublic<GpoAddonPlan[]>("GET", "/payments/gpo/plans");
}

export function getOrganizationGpoOverview(organizationId: string) {
  return callNaPista<OrganizationGpoOverview>("GET", `/organizations/${organizationId}/payments/gpo`);
}

export function subscribeOrganizationGpo(
  organizationId: string,
  planKey: string,
  options: SubscribeOwnGpoOptions = {},
) {
  return callNaPista<SubscribeGpoResult>("POST", `/organizations/${organizationId}/payments/gpo/subscribe`, {
    planKey,
    ...options,
  });
}

export function cancelOrganizationGpo(organizationId: string) {
  return callNaPista<OrganizationGpoSubscription>("POST", `/organizations/${organizationId}/payments/gpo/cancel`, {});
}

export function startManagementSubscriptionPayment(organizationId: string, planKey?: string) {
  return callNaPista<StartSubscriptionPaymentResult>(
    "POST",
    `/organizations/${organizationId}/payments/subscription/pay`,
    planKey ? { planKey } : {},
  );
}

export function listOrganizationPaymentIntents(organizationId: string, limit = 30) {
  return callNaPista<PaymentIntent[]>("GET", `/organizations/${organizationId}/payments/intents?limit=${limit}`);
}

export function getOrganizationPaymentIntent(organizationId: string, intentId: string) {
  return callNaPista<PaymentIntent>("GET", `/organizations/${organizationId}/payments/intents/${intentId}`);
}

export function listOrganizationLedger(organizationId: string, limit = 50) {
  return callNaPista<MerchantLedgerEntry[]>("GET", `/organizations/${organizationId}/payments/ledger?limit=${limit}`);
}

export function formatAoaDecimal(value: string | number | null | undefined, currency = "AOA"): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "0,00 Kz";
  const formatted = new Intl.NumberFormat("pt-PT", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
  return currency === "AOA" ? `${formatted} Kz` : `${formatted} ${currency}`;
}
