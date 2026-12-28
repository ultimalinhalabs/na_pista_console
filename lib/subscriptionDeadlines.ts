import type { OrganizationGpoSubscription } from "./api/payments";
import type { Subscription } from "./api/subscriptions";

export type DeadlineUrgency = "ok" | "soon" | "urgent" | "expired" | "pending" | "none";

export interface SubscriptionDeadlineInfo {
  urgency: DeadlineUrgency;
  tone: "success" | "warning" | "danger" | "info";
  dueDateIso: string | null;
  dueDateLabel: string;
  daysRemaining: number | null;
  elapsedPercent: number | null;
  badgeText: string;
  headline: string;
  detail: string;
  showGlobalBanner: boolean;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function formatPtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = d.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function computeProgress(startIso: string | null, endIso: string | null, nowMs: number): number | null {
  if (!startIso || !endIso) return null;
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  const pct = Math.round(((nowMs - start) / (end - start)) * 100);
  return Math.max(0, Math.min(100, pct));
}

function daysLabel(days: number): string {
  if (days < 0) {
    const abs = Math.abs(days);
    return abs === 1 ? "Expirado há 1 dia" : `Expirado há ${abs} dias`;
  }
  if (days === 0) return "Expira hoje";
  if (days === 1) return "Falta 1 dia";
  return `Faltam ${days} dias`;
}

/**
 * Evaluates a merchant's Na Pista management subscription deadline, remaining days,
 * cycle progress, and whether an attention banner should be shown across the Console.
 */
export function evaluateSubscriptionDeadline(
  sub: Subscription | null | undefined,
  now: Date = new Date(),
): SubscriptionDeadlineInfo {
  if (!sub) {
    return {
      urgency: "pending",
      tone: "warning",
      dueDateIso: null,
      dueDateLabel: "—",
      daysRemaining: null,
      elapsedPercent: null,
      badgeText: "Sem plano",
      headline: "Esta organização ainda não tem um plano activo",
      detail: "Escolhe um pacote comercial para activar os módulos da tua operação.",
      showGlobalBanner: true,
    };
  }

  const nowMs = now.getTime();
  const targetIso = sub.status === "TRIALING" ? sub.trialEndsAt ?? sub.currentPeriodEnd : sub.currentPeriodEnd ?? sub.trialEndsAt;
  const dueDateLabel = formatPtDate(targetIso);
  const elapsedPercent = computeProgress(sub.currentPeriodStart ?? sub.createdAt, targetIso, nowMs);

  let daysRemaining: number | null = null;
  if (targetIso) {
    const diffMs = new Date(targetIso).getTime() - nowMs;
    daysRemaining = diffMs >= 0 ? Math.ceil(diffMs / MS_PER_DAY) : -Math.ceil(Math.abs(diffMs) / MS_PER_DAY);
    if (diffMs > 0 && diffMs < MS_PER_DAY && new Date(targetIso).toISOString().slice(0, 10) === now.toISOString().slice(0, 10)) {
      daysRemaining = 0;
    }
  }

  if (sub.status === "PENDING") {
    return {
      urgency: "pending",
      tone: "warning",
      dueDateIso: targetIso,
      dueDateLabel,
      daysRemaining,
      elapsedPercent: null,
      badgeText: "Aguarda pagamento",
      headline: `Plano ${sub.planName} aguarda pagamento`,
      detail: "Conclui o pagamento via EMIS GPO para activar imediatamente os módulos contratados.",
      showGlobalBanner: true,
    };
  }

  if (sub.status === "PAST_DUE" || sub.status === "SUSPENDED" || sub.status === "EXPIRED") {
    return {
      urgency: "expired",
      tone: "danger",
      dueDateIso: targetIso,
      dueDateLabel,
      daysRemaining,
      elapsedPercent: 100,
      badgeText: sub.status === "SUSPENDED" ? "Suspensa" : sub.status === "PAST_DUE" ? "Em atraso" : "Expirada",
      headline: `Subscrição ${sub.planName} ${sub.status === "SUSPENDED" ? "suspensa" : "expirada / em atraso"}`,
      detail: targetIso
        ? `O período terminou em ${dueDateLabel}. Renova agora via EMIS GPO para restabelecer todos os módulos.`
        : "Regulariza ou renova o teu plano via EMIS GPO para retomar a operação completa.",
      showGlobalBanner: true,
    };
  }

  if (sub.status === "CANCELED") {
    return {
      urgency: "none",
      tone: "info",
      dueDateIso: sub.canceledAt,
      dueDateLabel: formatPtDate(sub.canceledAt),
      daysRemaining: null,
      elapsedPercent: null,
      badgeText: "Cancelada",
      headline: `Subscrição ${sub.planName} cancelada`,
      detail: "Adere novamente a um plano para reactivar os módulos da organização.",
      showGlobalBanner: true,
    };
  }

  if (sub.status === "TRIALING") {
    const expired = daysRemaining !== null && daysRemaining < 0;
    const urgent = daysRemaining !== null && daysRemaining <= 2;
    return {
      urgency: expired ? "expired" : urgent ? "urgent" : "soon",
      tone: expired || urgent ? "danger" : "warning",
      dueDateIso: targetIso,
      dueDateLabel,
      daysRemaining,
      elapsedPercent,
      badgeText: daysRemaining !== null ? daysLabel(daysRemaining) : "Experimental",
      headline:
        daysRemaining !== null
          ? `Período experimental (${sub.planName}) · ${daysLabel(daysRemaining)}`
          : `Período experimental activo (${sub.planName})`,
      detail: targetIso
        ? `O teste termina em ${dueDateLabel}. Subscreve o plano Pró ou Enterprise antes do prazo para evitar interrupções.`
        : "Subscreve um plano pago antes do fim do período experimental para manter o acesso contínuo.",
      showGlobalBanner: true,
    };
  }

  // ACTIVE
  if (daysRemaining !== null && daysRemaining < 0) {
    return {
      urgency: "expired",
      tone: "danger",
      dueDateIso: targetIso,
      dueDateLabel,
      daysRemaining,
      elapsedPercent: 100,
      badgeText: daysLabel(daysRemaining),
      headline: `Plano ${sub.planName} venceu em ${dueDateLabel}`,
      detail: "Renova imediatamente via EMIS GPO para evitar a suspensão dos módulos.",
      showGlobalBanner: true,
    };
  }

  if (daysRemaining !== null && daysRemaining <= 3) {
    return {
      urgency: "urgent",
      tone: "danger",
      dueDateIso: targetIso,
      dueDateLabel,
      daysRemaining,
      elapsedPercent,
      badgeText: daysLabel(daysRemaining),
      headline: `Renovação urgente · ${sub.planName} (${daysLabel(daysRemaining)})`,
      detail: `A tua subscrição vence em ${dueDateLabel}. Paga antecipadamente via EMIS GPO para manter a loja e o backoffice sem paragens.`,
      showGlobalBanner: true,
    };
  }

  if (daysRemaining !== null && daysRemaining <= 7) {
    return {
      urgency: "soon",
      tone: "warning",
      dueDateIso: targetIso,
      dueDateLabel,
      daysRemaining,
      elapsedPercent,
      badgeText: daysLabel(daysRemaining),
      headline: `Renovação próxima · ${sub.planName} (${daysLabel(daysRemaining)})`,
      detail: `Próxima data limite de pagamento: ${dueDateLabel}. Podes renovar já via EMIS GPO.`,
      showGlobalBanner: true,
    };
  }

  return {
    urgency: "ok",
    tone: "success",
    dueDateIso: targetIso,
    dueDateLabel,
    daysRemaining,
    elapsedPercent,
    badgeText: daysRemaining !== null ? daysLabel(daysRemaining) : "Activa",
    headline: `Plano ${sub.planName} activo`,
    detail: targetIso ? `Próxima renovação prevista até ${dueDateLabel}.` : "Subscrição activa sem data de término definida.",
    showGlobalBanner: false,
  };
}

/**
 * Evaluates a merchant's EMIS GPO add-on subscription deadline (free tier has no expiry;
 * paid tiers 10k / 20k / 50k renew every 30 days).
 */
export function evaluateGpoDeadline(
  sub: OrganizationGpoSubscription | null | undefined,
  now: Date = new Date(),
): SubscriptionDeadlineInfo | null {
  if (!sub) return null;
  if (sub.monthlyPriceMinor === 0 && sub.status === "ACTIVE") {
    return {
      urgency: "ok",
      tone: "success",
      dueDateIso: null,
      dueDateLabel: "Sem expiração",
      daysRemaining: null,
      elapsedPercent: null,
      badgeText: "Escalão gratuito",
      headline: `${sub.gpoPlanName} activo (sem mensalidade)`,
      detail: `Taxa de ${sub.commissionPercent}% por venda paga. Podes migrar a qualquer momento para um escalão mensal com comissão reduzida.`,
      showGlobalBanner: false,
    };
  }

  const nowMs = now.getTime();
  const targetIso = sub.currentPeriodEnd;
  const dueDateLabel = formatPtDate(targetIso);
  const elapsedPercent = computeProgress(sub.currentPeriodStart ?? sub.activatedAt, targetIso, nowMs);

  let daysRemaining: number | null = null;
  if (targetIso) {
    const diffMs = new Date(targetIso).getTime() - nowMs;
    daysRemaining = diffMs >= 0 ? Math.ceil(diffMs / MS_PER_DAY) : -Math.ceil(Math.abs(diffMs) / MS_PER_DAY);
  }

  if (sub.status === "PENDING_PAYMENT") {
    return {
      urgency: "pending",
      tone: "warning",
      dueDateIso: targetIso,
      dueDateLabel,
      daysRemaining,
      elapsedPercent: null,
      badgeText: "Aguarda pagamento",
      headline: `${sub.gpoPlanName} aguarda confirmação`,
      detail: "Conclui o pagamento EMIS GPO para activar este escalão.",
      showGlobalBanner: false,
    };
  }

  if (daysRemaining !== null && daysRemaining <= 5) {
    const expired = daysRemaining < 0;
    return {
      urgency: expired ? "expired" : "soon",
      tone: expired ? "danger" : "warning",
      dueDateIso: targetIso,
      dueDateLabel,
      daysRemaining,
      elapsedPercent: expired ? 100 : elapsedPercent,
      badgeText: daysLabel(daysRemaining),
      headline: `${sub.gpoPlanName} · ${daysLabel(daysRemaining)}`,
      detail: `Validade até ${dueDateLabel}. Renova o escalão para manter a comissão reduzida de ${sub.commissionPercent}%.`,
      showGlobalBanner: false,
    };
  }

  return {
    urgency: "ok",
    tone: "success",
    dueDateIso: targetIso,
    dueDateLabel,
    daysRemaining,
    elapsedPercent,
    badgeText: daysRemaining !== null ? daysLabel(daysRemaining) : "Activo",
    headline: `${sub.gpoPlanName} activo`,
    detail: targetIso ? `Renovação do escalão até ${dueDateLabel}.` : "Activo.",
    showGlobalBanner: false,
  };
}
