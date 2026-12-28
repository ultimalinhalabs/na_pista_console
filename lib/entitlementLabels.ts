import type { PlanEntitlement, SubscriptionStatus } from "./api/subscriptions";

export const MODULES_CHANGED_EVENT = "na-pista:modules-changed";

export function notifyModulesChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(MODULES_CHANGED_EVENT));
  }
}

export const ENTITLEMENT_LABELS: Record<string, { label: string; short: string }> = {
  "catalog.enabled": { label: "Catálogo e Inventário", short: "Catálogo" },
  "orders.enabled": { label: "Pedidos e Encomendas", short: "Pedidos" },
  "customers.enabled": { label: "Clientes", short: "Clientes" },
  "services.enabled": { label: "Serviços, Profissionais e Marcações", short: "Serviços" },
  "storefront.enabled": { label: "Loja Pública (Storefront)", short: "Loja Pública" },
  "storefront.checkout.enabled": { label: "Checkout Público Online", short: "Checkout Online" },
  "notifications.custom_smtp.enabled": { label: "SMTP Próprio (Notificações)", short: "SMTP Próprio" },
  "products.max": { label: "Limite de produtos", short: "Máx. produtos" },
  "services.max": { label: "Limite de serviços", short: "Máx. serviços" },
  "members.max": { label: "Limite de membros da equipa", short: "Máx. membros" },
};

export const LIVE_SUBSCRIPTION_STATUSES: ReadonlySet<SubscriptionStatus> = new Set([
  "PENDING",
  "TRIALING",
  "ACTIVE",
  "PAST_DUE",
  "SUSPENDED",
]);

export function isLiveSubscription(status: SubscriptionStatus | undefined | null): boolean {
  return Boolean(status && LIVE_SUBSCRIPTION_STATUSES.has(status));
}

export function entitlementLabel(key: string): string {
  return ENTITLEMENT_LABELS[key]?.label ?? key;
}

export function entitlementShortLabel(key: string): string {
  return ENTITLEMENT_LABELS[key]?.short ?? key;
}

export function formatPlanPrice(priceMinor: number | null, currency: string | null, billingPeriodDays: number | null): string {
  if (priceMinor === null || !currency) {
    return "Sob consulta / configuração local";
  }
  const major = (priceMinor / 100).toLocaleString("pt-PT", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const suffix = billingPeriodDays ? ` / ${billingPeriodDays} dias` : "";
  return `${major} ${currency}${suffix}`;
}

export function splitEntitlements(entries: PlanEntitlement[]) {
  const modules = entries.filter((e) => e.valueType === "BOOLEAN");
  const limits = entries.filter((e) => e.valueType === "LIMIT");
  return { modules, limits };
}
