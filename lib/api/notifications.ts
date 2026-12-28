import { callNaPista } from "./naPistaClient";

export type MerchantToggleEventKey =
  | "order_paid_merchant"
  | "order_paid_customer"
  | "order_submitted_merchant"
  | "order_submitted_customer"
  | "order_confirmed_customer"
  | "order_completed_customer"
  | "order_canceled_customer"
  | "order_payment_failed_customer"
  | "appointment_lifecycle_customer"
  | "inventory_zero_stock_merchant";

export type NotificationTransportMode = "PLATFORM_DEFAULT" | "MERCHANT_SMTP";

export type NotificationStatus =
  | "PENDING"
  | "SENDING"
  | "SENT"
  | "RETRY_SCHEDULED"
  | "FAILED"
  | "DEAD_LETTER"
  | "SKIPPED";

export interface OrganizationNotificationSettings {
  organizationId: string;
  transportMode: NotificationTransportMode;
  customSmtpEntitled: boolean;
  fromName: string | null;
  fromEmail: string | null;
  replyToEmail: string | null;
  alertRecipients: string[];
  smtpHost: string | null;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string | null;
  smtpPasswordConfigured: boolean;
  fallbackToPlatform: boolean;
  enabledEvents: Record<MerchantToggleEventKey, boolean>;
  lastVerifiedAt: string | null;
  lastError: string | null;
  sharedDailyLimit: number;
  sharedUsedToday: number;
  updatedAt: string | null;
}

export interface UpdateNotificationSettingsInput {
  transportMode: NotificationTransportMode;
  fromName?: string | null;
  fromEmail?: string | null;
  replyToEmail?: string | null;
  alertRecipients?: string[];
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpSecure?: boolean;
  smtpUser?: string | null;
  smtpPass?: string;
  fallbackToPlatform?: boolean;
  enabledEvents?: Partial<Record<MerchantToggleEventKey, boolean>>;
}

export interface NotificationMessageView {
  id: string;
  organizationId: string | null;
  scope: "PLATFORM" | "MERCHANT_COMMERCE";
  eventType: string;
  priority: "CRITICAL" | "NORMAL";
  recipientEmail: string;
  recipientName: string | null;
  recipientRole: "PLATFORM_ADMIN" | "MERCHANT" | "CUSTOMER";
  subject: string;
  status: NotificationStatus;
  attempts: number;
  maxAttempts: number;
  providerUsed: string | null;
  failoverUsed: boolean;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  nextAttemptAt: string;
  sentAt: string | null;
  createdAt: string;
}

export interface NotificationDeliveryAttemptView {
  id: string;
  messageId: string;
  attemptNumber: number;
  provider: string;
  outcome: string;
  responseCode: string | null;
  latencyMs: number | null;
  errorSummary: string | null;
  createdAt: string;
}

export interface DispatchOutcome {
  messageId: string;
  status: "SENT" | "RETRY_SCHEDULED" | "DEAD_LETTER" | "SKIPPED";
  providerUsed: string | null;
  failoverUsed: boolean;
  errorCode?: string | null;
}

export interface AdminNotificationsOverview {
  usageDate: string;
  primaryProvider: "brevo" | "smtp";
  platformAlertEmails: string[];
  senderDefaults: {
    fromName: string;
    fromEmail: string;
    replyToEmail: string | null;
  };
  brevo: {
    configured: boolean;
    sentToday: number;
    failedToday: number;
    softLimit: number;
    dailyLimit: number;
    remainingBeforeSoftLimit: number;
    remainingHard: number;
  };
  platformSmtp: {
    configured: boolean;
    host: string | null;
    sentToday: number;
    failedToday: number;
    failoversToday: number;
  };
  statusCounts: Record<string, number>;
  recentMessages: NotificationMessageView[];
  recentAttempts: NotificationDeliveryAttemptView[];
}

export const MERCHANT_TOGGLE_CATALOG: ReadonlyArray<{
  key: MerchantToggleEventKey;
  group: "orders" | "services" | "inventory";
  label: string;
  description: string;
}> = [
  {
    key: "order_paid_merchant",
    group: "orders",
    label: "Alerta de venda paga (para a loja)",
    description: "Notifica a equipa assim que uma encomenda online é paga via EMIS GPO, com resumo líquido e comissão.",
  },
  {
    key: "order_paid_customer",
    group: "orders",
    label: "Recibo de pagamento (para o cliente)",
    description: "Envia comprovativo de pagamento EMIS GPO ao cliente final com link de acompanhamento.",
  },
  {
    key: "order_submitted_merchant",
    group: "orders",
    label: "Nova encomenda directa (para a loja)",
    description: "Avisa a loja quando um cliente submete uma encomenda sem pagamento online prévio.",
  },
  {
    key: "order_submitted_customer",
    group: "orders",
    label: "Confirmação de encomenda recebida (para o cliente)",
    description: "Confirma ao cliente que o pedido directo foi registado e aguarda contacto da loja.",
  },
  {
    key: "order_confirmed_customer",
    group: "orders",
    label: "Encomenda em processamento (para o cliente)",
    description: "Avisa o cliente quando confirma o pedido na dashboard e inicia a preparação/entrega.",
  },
  {
    key: "order_completed_customer",
    group: "orders",
    label: "Encomenda concluída / entregue (para o cliente)",
    description: "Envia email de conclusão assim que marca a encomenda como concluída.",
  },
  {
    key: "order_canceled_customer",
    group: "orders",
    label: "Encomenda cancelada (para o cliente)",
    description: "Informa o cliente se uma encomenda for cancelada pela loja.",
  },
  {
    key: "order_payment_failed_customer",
    group: "orders",
    label: "Falha no pagamento EMIS GPO (para o cliente)",
    description: "Envia link ao cliente para repetir o pagamento quando o GPO falha ou expira.",
  },
  {
    key: "appointment_lifecycle_customer",
    group: "services",
    label: "Marcações (agendada, reagendada ou cancelada)",
    description: "Notifica clientes com email registado sobre alterações às suas marcações de serviços.",
  },
  {
    key: "inventory_zero_stock_merchant",
    group: "inventory",
    label: "Alerta de stock a zero (para a loja)",
    description: "Envia um alerta diário à equipa sempre que o saldo de um produto chega a 0.",
  },
];

export const NOTIFICATION_EVENT_LABELS: Record<string, string> = {
  PLATFORM_SUBSCRIPTION_PAID: "Subscrição paga (GPO)",
  PLATFORM_SUBSCRIPTION_EXPIRING: "Aviso de expiração de plano",
  PLATFORM_SUBSCRIPTION_SUSPENDED: "Subscrição suspensa / em atraso",
  PLATFORM_GPO_ADDON_PAID: "Add-on EMIS GPO pago",
  PLATFORM_OWN_GPO_PAID_MERCHANT: "GPO Próprio 100k pago (loja)",
  PLATFORM_OWN_GPO_PAID_ADMIN_SLA: "SLA 15d GPO Próprio (interno)",
  PLATFORM_OWN_GPO_ACTIVATED: "GPO Próprio activado",
  PLATFORM_OWN_GPO_EXPIRED_NO_REFUND: "GPO Próprio expirado (15d)",
  PLATFORM_TEAM_INVITED: "Convite de equipa",
  PLATFORM_ORGANIZATION_CREATED_WELCOME: "Boas-vindas nova empresa",
  PLATFORM_ORGANIZATION_CREATED_ADMIN: "Nova empresa registada (interno)",
  PLATFORM_TEST_EMAIL: "Teste da plataforma",
  COMMERCE_ORDER_PAID_MERCHANT: "Venda paga (loja)",
  COMMERCE_ORDER_PAID_CUSTOMER: "Recibo de encomenda (cliente)",
  COMMERCE_ORDER_SUBMITTED_MERCHANT: "Nova encomenda directa (loja)",
  COMMERCE_ORDER_SUBMITTED_CUSTOMER: "Encomenda recebida (cliente)",
  COMMERCE_ORDER_CONFIRMED_CUSTOMER: "Encomenda em processamento",
  COMMERCE_ORDER_COMPLETED_CUSTOMER: "Encomenda concluída",
  COMMERCE_ORDER_CANCELED_CUSTOMER: "Encomenda cancelada",
  COMMERCE_ORDER_PAYMENT_FAILED_CUSTOMER: "Falha de pagamento (cliente)",
  COMMERCE_APPOINTMENT_CREATED_CUSTOMER: "Marcação agendada",
  COMMERCE_APPOINTMENT_RESCHEDULED_CUSTOMER: "Marcação reagendada",
  COMMERCE_APPOINTMENT_CANCELED_CUSTOMER: "Marcação cancelada",
  COMMERCE_INVENTORY_ZERO_STOCK_MERCHANT: "Stock a zero",
  MERCHANT_TEST_EMAIL: "Email de teste (loja)",
};

export function notificationEventLabel(eventType: string): string {
  return NOTIFICATION_EVENT_LABELS[eventType] ?? eventType;
}

export function notificationProviderLabel(provider: string | null): string {
  if (!provider) return "—";
  switch (provider) {
    case "BREVO":
      return "Brevo API";
    case "PLATFORM_SMTP":
      return "SMTP Plataforma";
    case "MERCHANT_SMTP":
      return "SMTP Próprio";
    default:
      return provider;
  }
}

export function getOrganizationNotificationSettings(organizationId: string) {
  return callNaPista<OrganizationNotificationSettings>("GET", `/organizations/${organizationId}/notifications/settings`);
}

export function updateOrganizationNotificationSettings(
  organizationId: string,
  input: UpdateNotificationSettingsInput,
) {
  return callNaPista<OrganizationNotificationSettings>(
    "PUT",
    `/organizations/${organizationId}/notifications/settings`,
    input,
  );
}

export function testOrganizationNotificationTransport(organizationId: string, toEmail: string) {
  return callNaPista<DispatchOutcome>("POST", `/organizations/${organizationId}/notifications/test`, { toEmail });
}

export function listOrganizationNotifications(
  organizationId: string,
  params?: { limit?: number; status?: NotificationStatus },
) {
  const qs = new URLSearchParams();
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.status) qs.set("status", params.status);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return callNaPista<NotificationMessageView[]>("GET", `/organizations/${organizationId}/notifications/messages${suffix}`);
}

export function getAdminNotificationsOverview() {
  return callNaPista<AdminNotificationsOverview>("GET", "/admin/notifications/overview");
}

export function retryAdminNotificationMessage(messageId: string) {
  return callNaPista<DispatchOutcome>("POST", `/admin/notifications/messages/${messageId}/retry`);
}

export function sendAdminPlatformTestEmail(toEmail: string) {
  return callNaPista<DispatchOutcome>("POST", "/admin/notifications/test", { toEmail });
}
