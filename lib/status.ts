import type { BadgeTone } from "../components/ui/Data";

/**
 * F29: one vocabulary for every status value the APIs return, so a status
 * reads the same on every page (previously raw enums like `ACTIVE` in most
 * modules and pt-PT labels only in Appointments). Values verified against
 * the backend enums; an unknown value renders as-is (never hidden).
 */
const STATUS: Record<string, Record<string, { label: string; tone: BadgeTone }>> = {
  catalog: {
    ACTIVE: { label: "Activo", tone: "success" },
    ARCHIVED: { label: "Arquivado", tone: "neutral" },
  },
  order: {
    DRAFT: { label: "Rascunho", tone: "neutral" },
    SUBMITTED: { label: "Recebido (online)", tone: "gold" },
    CONFIRMED: { label: "Confirmado", tone: "gold" },
    COMPLETED: { label: "Concluído", tone: "success" },
    CANCELED: { label: "Cancelado", tone: "neutral" },
  },
  visibility: {
    PUBLIC: { label: "Público", tone: "success" },
    PRIVATE: { label: "Privado", tone: "neutral" },
  },
  storefront: {
    DRAFT: { label: "Rascunho", tone: "neutral" },
    LIVE: { label: "Online", tone: "success" },
    PAUSED: { label: "Pausada", tone: "warning" },
  },
  appointment: {
    SCHEDULED: { label: "Agendada", tone: "gold" },
    COMPLETED: { label: "Concluída", tone: "success" },
    CANCELED: { label: "Cancelada", tone: "neutral" },
    NO_SHOW: { label: "Falta", tone: "warning" },
  },
  credential: {
    ACTIVE: { label: "Activa", tone: "success" },
    REVOKED: { label: "Revogada", tone: "neutral" },
  },
  webhook: {
    ACTIVE: { label: "Activo", tone: "success" },
    REVOKED: { label: "Revogado", tone: "neutral" },
  },
  membership: {
    active: { label: "Activo", tone: "success" },
    invited: { label: "Convidado", tone: "gold" },
    suspended: { label: "Suspenso", tone: "warning" },
  },
  invitation: {
    pending: { label: "Pendente", tone: "gold" },
    accepted: { label: "Aceite", tone: "success" },
    declined: { label: "Recusado", tone: "neutral" },
    revoked: { label: "Revogado", tone: "neutral" },
    expired: { label: "Expirado", tone: "warning" },
  },
  movement: {
    RECEIPT: { label: "Entrada", tone: "success" },
    ADJUSTMENT_IN: { label: "Ajuste +", tone: "gold" },
    ADJUSTMENT_OUT: { label: "Ajuste −", tone: "warning" },
  },
  subscription: {
    PENDING: { label: "Pendente", tone: "warning" },
    TRIALING: { label: "Período experimental", tone: "gold" },
    ACTIVE: { label: "Activa", tone: "success" },
    PAST_DUE: { label: "Em atraso", tone: "warning" },
    SUSPENDED: { label: "Suspensa", tone: "danger" },
    CANCELED: { label: "Cancelada", tone: "neutral" },
    EXPIRED: { label: "Expirada", tone: "neutral" },
  },
  organization: {
    ACTIVE: { label: "Activa", tone: "success" },
    SUSPENDED: { label: "Suspensa", tone: "danger" },
    ARCHIVED: { label: "Arquivada", tone: "neutral" },
  },
  gpo_subscription: {
    PENDING_PAYMENT: { label: "Aguarda pagamento", tone: "warning" },
    ACTIVE: { label: "Activo", tone: "success" },
    PAST_DUE: { label: "Em atraso", tone: "warning" },
    CANCELED: { label: "Cancelado", tone: "neutral" },
  },
  payment_intent: {
    CREATED: { label: "Criado", tone: "neutral" },
    AWAITING_PAYMENT: { label: "A aguardar pagamento", tone: "warning" },
    PAID: { label: "Pago", tone: "success" },
    FAILED: { label: "Falhado", tone: "danger" },
    EXPIRED: { label: "Expirado", tone: "neutral" },
    CANCELED: { label: "Cancelado", tone: "neutral" },
  },
  payout: {
    PENDING_PAYOUT: { label: "Por liquidar", tone: "gold" },
    SETTLED_TO_MERCHANT: { label: "Liquidado", tone: "success" },
    HELD: { label: "Retido", tone: "warning" },
  },
  order_payment: {
    NOT_REQUIRED: { label: "Na entrega / loja", tone: "neutral" },
    PENDING: { label: "Aguarda EMIS GPO", tone: "warning" },
    PAID: { label: "Pago (EMIS GPO)", tone: "success" },
    FAILED: { label: "Pagamento falhado", tone: "danger" },
    REFUNDED: { label: "Reembolsado", tone: "neutral" },
  },
  notification: {
    PENDING: { label: "Pendente", tone: "neutral" },
    SENDING: { label: "A enviar", tone: "gold" },
    SENT: { label: "Enviado", tone: "success" },
    RETRY_SCHEDULED: { label: "Reenvio agendado", tone: "warning" },
    FAILED: { label: "Falhado", tone: "danger" },
    DEAD_LETTER: { label: "Falha definitiva", tone: "danger" },
    SKIPPED: { label: "Ignorado", tone: "neutral" },
  },
};

export type StatusDomain = keyof typeof STATUS;

export function statusInfo(domain: StatusDomain, value: string): { label: string; tone: BadgeTone } {
  return STATUS[domain]?.[value] ?? { label: value, tone: "neutral" };
}

export const ROLE_LABELS: Record<string, string> = {
  OWNER: "Proprietário",
  ADMIN: "Administrador",
  MANAGER: "Gestor",
  STAFF: "Colaborador",
};
