"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession } from "../../../../../lib/session/SessionContext";
import { platformRoleCan } from "../../../../../lib/platformPermissions";
import {
  cancelOrganizationSubscription,
  getOrganizationEntitlements,
  getOrganizationSubscription,
  listPublicPlans,
  selectOrganizationSubscription,
  type Plan,
} from "../../../../../lib/api/subscriptions";
import {
  formatAoaDecimal,
  startManagementSubscriptionPayment,
  type PaymentIntent,
  type PaymentSession,
} from "../../../../../lib/api/payments";
import { GpoWebframeModal } from "../../../../../components/payments/GpoWebframeModal";
import {
  entitlementLabel,
  entitlementShortLabel,
  formatPlanPrice,
  isLiveSubscription,
  notifyModulesChanged,
  splitEntitlements,
} from "../../../../../lib/entitlementLabels";
import { useAsync } from "../../../../../lib/useAsync";
import { statusInfo } from "../../../../../lib/status";
import { evaluateSubscriptionDeadline, formatPtDate } from "../../../../../lib/subscriptionDeadlines";
import { PageHeader, Section } from "../../../../../components/patterns/Page";
import { Badge, DetailList } from "../../../../../components/ui/Data";
import { Alert, EmptyState, ErrorNotice, PermissionDenied, Skeleton } from "../../../../../components/ui/Feedback";
import { Button, ButtonLink } from "../../../../../components/ui/Button";
import { ConfirmDialog } from "../../../../../components/ui/Overlay";
import { Field } from "../../../../../components/ui/Form";
import { useToast } from "../../../../../components/ui/Toast";

/**
 * Standalone Merchant Plan & Subscription Page (ADR-078).
 * - Shows current subscription status, period/trial dates, and effective entitlements.
 * - Allows OWNER to choose a public plan when no live subscription exists (enters TRIALING
 *   if trialDays > 0 and first subscription, or PENDING awaiting payment/admin confirmation).
 * - Never simulates billing or silently activates paid plans.
 */
export default function OrganizationPlanPage() {
  const params = useParams<{ organizationId: string }>();
  const org = params.organizationId;
  const { identity } = useSession();
  const roleKey = identity?.memberships.find((m) => m.organizationId === org)?.roleKey;
  const canRead = platformRoleCan(roleKey, "subscription.read");
  const canManage = platformRoleCan(roleKey, "subscription.manage");
  const toast = useToast();

  const [onboarding, setOnboarding] = useState(false);
  const [selectingKey, setSelectingKey] = useState<string | null>(null);
  const [payingPlanKey, setPayingPlanKey] = useState<string | null>(null);
  const [selectError, setSelectError] = useState<unknown>(null);
  const [canceling, setCanceling] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [gpoModal, setGpoModal] = useState<{
    title: string;
    subtitle: string;
    intent: PaymentIntent;
    session: PaymentSession;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOnboarding(new URLSearchParams(window.location.search).get("onboarding") === "1");
    }
  }, []);

  const subscription = useAsync(() => getOrganizationSubscription(org), [org], { enabled: canRead });
  const entitlements = useAsync(() => getOrganizationEntitlements(org), [org], { enabled: canRead });
  const plans = useAsync(() => listPublicPlans(), [], { enabled: canRead });

  const breadcrumbs = [{ label: "Definições", href: `/o/${org}/settings` }, { label: "Plano e subscrição" }];

  if (!canRead) {
    return (
      <div>
        <PageHeader title="Plano e subscrição" breadcrumbs={breadcrumbs} />
        <PermissionDenied action="Apenas Proprietários, Administradores e Gestores podem consultar o plano desta organização." />
      </div>
    );
  }

  const sub = subscription.data;
  const hasLiveSub = isLiveSubscription(sub?.status);
  const subDeadline = evaluateSubscriptionDeadline(sub);
  const currentPlanObj = plans.data?.find((p) => p.key === sub?.planKey) ?? null;

  async function handleSelectPlan(plan: Plan) {
    setSelectingKey(plan.key);
    setSelectError(null);
    try {
      const created = await selectOrganizationSubscription(org, plan.key);
      subscription.setData(created);
      await entitlements.reload();
      notifyModulesChanged();
      if (created.status === "TRIALING") {
        toast.success(`Plano ${plan.name} iniciado em período experimental! Os módulos já estão activos.`);
      } else {
        toast.success(`Pedido de adesão ao plano ${plan.name} registado (estado: Pendente de activação).`);
      }
    } catch (err) {
      setSelectError(err);
    } finally {
      setSelectingKey(null);
    }
  }

  async function handlePayPlanWithGpo(planKey: string, planName: string, priceMinor: number | null, currency: string | null) {
    setPayingPlanKey(planKey);
    setSelectError(null);
    try {
      const res = await startManagementSubscriptionPayment(org, planKey);
      setGpoModal({
        title: `Pagar plano ${planName} (EMIS GPO)`,
        subtitle: priceMinor ? `Montante: ${formatAoaDecimal((priceMinor / 100).toFixed(2), currency ?? "AOA")}` : undefined as unknown as string,
        intent: res.paymentIntent,
        session: res.session,
      });
    } catch (err) {
      setSelectError(err);
    } finally {
      setPayingPlanKey(null);
    }
  }

  async function handleCancelSubscription() {
    const updated = await cancelOrganizationSubscription(org, cancelReason.trim() || undefined);
    subscription.setData(updated);
    setCancelReason("");
    await entitlements.reload();
    notifyModulesChanged();
    toast.success("Subscrição cancelada.");
  }

  const effectiveEntries = entitlements.data?.entitlements ?? [];
  const enabledModuleKeys = effectiveEntries.filter((e) => e.key.endsWith(".enabled") && e.value === true).map((e) => e.key);

  return (
    <div>
      <PageHeader
        title="Plano e subscrição"
        description="Gere o pacote subscrito pela organização e consulta os módulos e limites efectivamente activos no servidor."
        breadcrumbs={breadcrumbs}
        actions={
          hasLiveSub && (sub?.status === "ACTIVE" || sub?.status === "TRIALING") ? (
            <ButtonLink href={`/o/${org}`} variant="primary">
              Ir para a visão geral
            </ButtonLink>
          ) : undefined
        }
      />

      {onboarding && !hasLiveSub && (
        <Alert tone="info" title="Organização criada com sucesso">
          Escolhe abaixo o pacote adequado ao teu negócio (catálogo, serviços ou completo) para activar os módulos desta organização.
        </Alert>
      )}

      {!canManage && (
        <Alert tone="info" title="Só leitura">
          Apenas o Proprietário da organização pode aderir a um plano ou cancelar a subscrição.
        </Alert>
      )}

      <Section title="Subscrição actual">
        {subscription.error ? (
          <ErrorNotice error={subscription.error} onRetry={() => void subscription.reload()} />
        ) : subscription.loading && sub === null ? (
          <Skeleton height={110} />
        ) : !sub ? (
          <EmptyState
            title="Sem subscrição activa"
            description="Esta organização ainda não subscreveu nenhum plano. Escolhe um dos pacotes disponíveis abaixo para activar os módulos do Na Pista."
          />
        ) : (
          <div className="card stack">
            <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
              <div className="stack-sm" style={{ gap: 4 }}>
                <div className="row">
                  <strong style={{ fontSize: 16 }}>{sub.planName}</strong>
                  <Badge tone={statusInfo("subscription", sub.status).tone}>{statusInfo("subscription", sub.status).label}</Badge>
                  {subDeadline.badgeText !== statusInfo("subscription", sub.status).label && (
                    <Badge tone={subDeadline.tone === "info" ? "neutral" : subDeadline.tone}>{subDeadline.badgeText}</Badge>
                  )}
                </div>
                <span className="subtle mono" style={{ fontSize: 12 }}>
                  {sub.planKey}
                </span>
              </div>
              <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                {canManage && currentPlanObj?.priceMinor && currentPlanObj.priceMinor > 0 && (
                  <Button
                    size="sm"
                    variant={subDeadline.urgency === "ok" ? "secondary" : "primary"}
                    loading={payingPlanKey === sub.planKey}
                    disabled={payingPlanKey !== null}
                    onClick={() => handlePayPlanWithGpo(sub.planKey, sub.planName, currentPlanObj.priceMinor, currentPlanObj.currency)}
                  >
                    {sub.status === "ACTIVE" ? "Renovar agora (EMIS GPO)" : "Pagar e activar (EMIS GPO)"}
                  </Button>
                )}
                {canManage && hasLiveSub && (
                  <Button size="sm" variant="danger" onClick={() => setCanceling(true)}>
                    Cancelar subscrição
                  </Button>
                )}
              </div>
            </div>

            {/* Prazo & Ciclo de Pagamento */}
            <div
              className="stack-sm"
              style={{
                padding: 12,
                borderRadius: 8,
                border: "1px solid var(--np-border)",
                background: "var(--np-surface-2, rgba(255,255,255,0.02))",
              }}
            >
              <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ fontSize: 13 }}>{subDeadline.headline}</strong>
                <span className="subtle" style={{ fontSize: 12 }}>
                  Data limite: <strong>{subDeadline.dueDateLabel}</strong>
                </span>
              </div>
              <span className="muted" style={{ fontSize: 13 }}>
                {subDeadline.detail}
              </span>
              {subDeadline.elapsedPercent !== null && (
                <div
                  aria-label={`Progresso do ciclo de facturação: ${subDeadline.elapsedPercent}%`}
                  style={{
                    height: 6,
                    width: "100%",
                    borderRadius: 999,
                    background: "var(--np-border)",
                    overflow: "hidden",
                    marginTop: 4,
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${subDeadline.elapsedPercent}%`,
                      background:
                        subDeadline.tone === "danger"
                          ? "var(--np-danger, #dc2626)"
                          : subDeadline.tone === "warning"
                            ? "var(--np-warning, #d97706)"
                            : "var(--np-success, #16a34a)",
                      transition: "width 0.25s ease",
                    }}
                  />
                </div>
              )}
            </div>

            {sub.status === "PENDING" && (
              <Alert tone="warning" title="A aguardar activação">
                <div className="stack-sm">
                  <span>
                    A tua adesão foi registada em estado <strong>Pendente</strong>. Paga agora via EMIS GPO (Multicaixa Express / QR) para activar os módulos imediatamente após confirmação do servidor.
                  </span>
                  {canManage && (
                    <div>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={payingPlanKey === sub.planKey}
                        disabled={payingPlanKey !== null}
                        onClick={() => {
                          const planObj = plans.data?.find((p) => p.key === sub.planKey);
                          void handlePayPlanWithGpo(sub.planKey, sub.planName, planObj?.priceMinor ?? null, planObj?.currency ?? "AOA");
                        }}
                      >
                        Pagar e activar agora (EMIS GPO)
                      </Button>
                    </div>
                  )}
                </div>
              </Alert>
            )}
            {sub.status === "TRIALING" && (
              <Alert tone="success" title="Período experimental activo">
                Os módulos deste plano estão disponíveis até <strong>{formatPtDate(sub.trialEndsAt)}</strong>.{" "}
                {enabledModuleKeys.includes("catalog.enabled") ? <Link href={`/o/${org}/products`}>Abrir catálogo de produtos</Link> : <Link href={`/o/${org}`}>Abrir visão geral</Link>}.
              </Alert>
            )}
            {sub.status === "ACTIVE" && (
              <Alert tone="success" title="Subscrição activa">
                Todos os módulos contratados neste plano estão operacionais até <strong>{formatPtDate(sub.currentPeriodEnd)}</strong>.{" "}
                {enabledModuleKeys.includes("catalog.enabled") ? <Link href={`/o/${org}/products`}>Gerir catálogo</Link> : <Link href={`/o/${org}`}>Abrir visão geral</Link>}.
              </Alert>
            )}
            {(sub.status === "SUSPENDED" || sub.status === "PAST_DUE") && (
              <Alert tone="danger" title="Acesso restrito">
                A subscrição encontra-se em estado <strong>{statusInfo("subscription", sub.status).label}</strong>. Regulariza o pagamento via EMIS GPO ou contacta a administração da plataforma.
              </Alert>
            )}

            <DetailList
              items={[
                { label: "Início do período", value: formatPtDate(sub.currentPeriodStart) },
                { label: "Data limite / Fim do período", value: formatPtDate(sub.currentPeriodEnd) },
                ...(sub.trialEndsAt ? [{ label: "Fim do período experimental", value: formatPtDate(sub.trialEndsAt) }] : []),
                ...(sub.canceledAt ? [{ label: "Cancelada em", value: formatPtDate(sub.canceledAt) }] : []),
                ...(sub.cancelReason ? [{ label: "Motivo do cancelamento", value: sub.cancelReason }] : []),
              ]}
            />
          </div>
        )}
      </Section>

      <Section title="Módulos e limites efectivos" description="Avaliados directamente pelo servidor Na Pista com base na subscrição e estado actual da organização.">
        {entitlements.error ? (
          <ErrorNotice error={entitlements.error} />
        ) : entitlements.loading && !entitlements.data ? (
          <Skeleton height={80} />
        ) : effectiveEntries.length === 0 ? (
          <EmptyState
            title="Nenhum módulo activo"
            description="Quando a subscrição estiver em período experimental ou activa, os módulos e limites efectivos aparecem aqui."
          />
        ) : (
          <div className="card">
            <DetailList
              items={effectiveEntries.map((entry) => ({
                label: entitlementLabel(entry.key),
                value:
                  typeof entry.value === "boolean" ? (
                    <Badge tone={entry.value ? "success" : "neutral"}>{entry.value ? "Activo" : "Inactivo"}</Badge>
                  ) : (
                    <span className="mono">{String(entry.value)}</span>
                  ),
              }))}
            />
          </div>
        )}
      </Section>

      <Section
        title="Pacotes disponíveis"
        description={
          hasLiveSub
            ? "Já tens uma subscrição em curso. Para mudar de pacote enquanto não há cobrança automática, cancela a subscrição actual ou solicita a alteração à administração da plataforma."
            : "Escolhe o pacote adequado ao teu modelo de negócio (produtos, serviços ou híbrido)."
        }
      >
        {selectError ? <ErrorNotice error={selectError} /> : null}
        {plans.error ? (
          <ErrorNotice error={plans.error} />
        ) : plans.loading && !plans.data ? (
          <Skeleton height={160} />
        ) : !plans.data || plans.data.length === 0 ? (
          <EmptyState
            title="Nenhum pacote público configurado"
            description="Um administrador da plataforma precisa de criar e publicar os pacotes comerciais na área de Administração (/admin)."
          />
        ) : (
          <div className="grid-3">
            {plans.data.map((plan) => {
              const { modules, limits } = splitEntitlements(plan.entitlements);
              const isCurrent = hasLiveSub && sub?.planKey === plan.key;
              return (
                <article key={plan.id} className="card stack" style={{ justifyContent: "space-between" }}>
                  <div className="stack-sm">
                    <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                      <strong>{plan.name}</strong>
                      {isCurrent && <Badge tone="gold">Actual</Badge>}
                    </div>
                    {plan.description && (
                      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                        {plan.description}
                      </p>
                    )}
                    <div style={{ fontSize: 15, fontWeight: 600, marginTop: 4 }}>
                      {formatPlanPrice(plan.priceMinor, plan.currency, plan.billingPeriodDays)}
                    </div>
                    {plan.trialDays > 0 && <Badge tone="gold">{plan.trialDays} dias experimentais</Badge>}

                    <div className="stack-sm" style={{ marginTop: 8 }}>
                      <span className="subtle" style={{ fontSize: 12 }}>
                        Módulos incluídos
                      </span>
                      <div className="row">
                        {modules.filter((m) => m.value === true).length === 0 ? (
                          <span className="subtle" style={{ fontSize: 12 }}>
                            Nenhum módulo activo
                          </span>
                        ) : (
                          modules
                            .filter((m) => m.value === true)
                            .map((m) => (
                              <Badge key={m.key} tone="success">
                                {entitlementShortLabel(m.key)}
                              </Badge>
                            ))
                        )}
                      </div>
                    </div>

                    {limits.length > 0 && (
                      <ul className="stack-sm muted" style={{ listStyle: "none", margin: "4px 0 0", padding: 0, fontSize: 12 }}>
                        {limits.map((lim) => (
                          <li key={lim.key}>
                            {entitlementShortLabel(lim.key)}: <strong className="mono">{String(lim.value)}</strong>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {canManage && (
                    <div className="stack-sm">
                      {!hasLiveSub && plan.trialDays > 0 ? (
                        <Button
                          variant="primary"
                          loading={selectingKey === plan.key}
                          disabled={selectingKey !== null || payingPlanKey !== null}
                          onClick={() => handleSelectPlan(plan)}
                          style={{ width: "100%", justifyContent: "center" }}
                        >
                          Iniciar período experimental
                        </Button>
                      ) : plan.priceMinor && plan.priceMinor > 0 ? (
                        <>
                          <Button
                            variant={isCurrent && sub?.status === "ACTIVE" ? "secondary" : "primary"}
                            loading={payingPlanKey === plan.key}
                            disabled={selectingKey !== null || payingPlanKey !== null}
                            onClick={() => handlePayPlanWithGpo(plan.key, plan.name, plan.priceMinor, plan.currency)}
                            style={{ width: "100%", justifyContent: "center" }}
                          >
                            {isCurrent && sub?.status === "ACTIVE"
                              ? "Renovar com EMIS GPO"
                              : "Pagar e activar (EMIS GPO)"}
                          </Button>
                          {!hasLiveSub && (
                            <Button
                              variant="ghost"
                              size="sm"
                              loading={selectingKey === plan.key}
                              disabled={selectingKey !== null || payingPlanKey !== null}
                              onClick={() => handleSelectPlan(plan)}
                              style={{ width: "100%", justifyContent: "center" }}
                            >
                              Aderir a este plano
                            </Button>
                          )}
                        </>
                      ) : !hasLiveSub ? (
                        <Button
                          variant="primary"
                          loading={selectingKey === plan.key}
                          disabled={selectingKey !== null || payingPlanKey !== null}
                          onClick={() => handleSelectPlan(plan)}
                          style={{ width: "100%", justifyContent: "center" }}
                        >
                          Aderir a este plano
                        </Button>
                      ) : null}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </Section>

      <Section
        title="Pagamentos online para consumidores (EMIS GPO)"
        description="O módulo para receber pagamentos dos clientes finais na Loja Online é contratado à parte (escalões Grátis 20%, 10k 15%, 20k 10% ou 50k 5%)."
      >
        <div className="card row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <span className="muted" style={{ fontSize: 14 }}>
            Activa pagamentos online Multicaixa Express / QR na tua loja e acompanha as comissões no extracto financeiro.
          </span>
          <ButtonLink href={`/o/${org}/payments`} variant="secondary">
            Gerir Pagamentos (GPO) →
          </ButtonLink>
        </div>
      </Section>

      <GpoWebframeModal
        open={Boolean(gpoModal)}
        organizationId={org}
        title={gpoModal?.title ?? "Pagamento EMIS GPO"}
        subtitle={gpoModal?.subtitle}
        intent={gpoModal?.intent ?? null}
        session={gpoModal?.session ?? null}
        onClose={() => setGpoModal(null)}
        onPaid={async () => {
          await Promise.all([subscription.reload(), entitlements.reload()]);
          notifyModulesChanged();
          toast.success("Pagamento confirmado! A sua subscrição já está activa.");
        }}
      />

      <ConfirmDialog
        open={canceling}
        onClose={() => setCanceling(false)}
        title="Cancelar subscrição?"
        description="A subscrição passa imediatamente a Cancelada e os módulos deixam de estar activos até aderires a um novo plano."
        confirmLabel="Cancelar subscrição"
        onConfirm={handleCancelSubscription}
      >
        <Field label="Motivo (opcional)">
          <input id="cancel-reason" className="input" maxLength={500} placeholder="Ex.: Mudança de plano" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
        </Field>
      </ConfirmDialog>
    </div>
  );
}
