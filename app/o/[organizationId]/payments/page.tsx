"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { GpoWebframeModal } from "../../../../components/payments/GpoWebframeModal";
import { PageHeader, Section } from "../../../../components/patterns/Page";
import { Button, ButtonLink } from "../../../../components/ui/Button";
import { Badge, DataTable, DetailList, Stat, type Column } from "../../../../components/ui/Data";
import { Alert, EmptyState, ErrorNotice, PermissionDenied, Skeleton } from "../../../../components/ui/Feedback";
import { ConfirmDialog } from "../../../../components/ui/Overlay";
import { useToast } from "../../../../components/ui/Toast";
import {
  cancelOrganizationGpo,
  formatAoaDecimal,
  getOrganizationGpoOverview,
  listOrganizationLedger,
  listOrganizationPaymentIntents,
  subscribeOrganizationGpo,
  type GpoAddonPlan,
  type MerchantLedgerEntry,
  type PaymentIntent,
  type PaymentSession,
} from "../../../../lib/api/payments";
import { roleCan } from "../../../../lib/permissions";
import { useSession } from "../../../../lib/session/SessionContext";
import { statusInfo } from "../../../../lib/status";
import { evaluateGpoDeadline, formatPtDate } from "../../../../lib/subscriptionDeadlines";
import { useAsync } from "../../../../lib/useAsync";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return iso.slice(0, 16).replace("T", " ");
}

function purposeLabel(purpose: PaymentIntent["purpose"]): string {
  switch (purpose) {
    case "SUBSCRIPTION_PLAN":
      return "Plano de gestão (Domínio A)";
    case "GPO_ADDON":
      return "Recurso EMIS GPO (Domínio A)";
    case "STOREFRONT_ORDER":
      return "Venda na Loja Online (Domínio B)";
  }
}

export default function OrganizationPaymentsPage() {
  const params = useParams<{ organizationId: string }>();
  const org = params.organizationId;
  const { identity } = useSession();
  const roleKey = identity?.memberships.find((m) => m.organizationId === org)?.roleKey;
  const canRead = roleCan(roleKey, "payments.read");
  const canManage = roleCan(roleKey, "payments.manage");
  const toast = useToast();

  const overview = useAsync(() => getOrganizationGpoOverview(org), [org], { enabled: canRead });
  const ledger = useAsync(() => listOrganizationLedger(org, 50), [org], { enabled: canRead });
  const intents = useAsync(() => listOrganizationPaymentIntents(org, 30), [org], { enabled: canRead });

  const [subscribingKey, setSubscribingKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [canceling, setCanceling] = useState(false);
  const [activeModal, setActiveModal] = useState<{
    title: string;
    subtitle: string;
    intent: PaymentIntent;
    session: PaymentSession;
  } | null>(null);

  const breadcrumbs = [{ label: "Operação" }, { label: "Pagamentos (GPO)" }];

  if (!canRead) {
    return (
      <div>
        <PageHeader title="Pagamentos online (EMIS GPO)" breadcrumbs={breadcrumbs} />
        <PermissionDenied action="Apenas Proprietários, Administradores e Gestores podem consultar o módulo de pagamentos GPO." />
      </div>
    );
  }

  async function reloadAll() {
    await Promise.all([overview.reload(), ledger.reload(), intents.reload()]);
  }

  async function handleSelectTier(plan: GpoAddonPlan) {
    setSubscribingKey(plan.key);
    setActionError(null);
    try {
      const res = await subscribeOrganizationGpo(org, plan.key);
      if (res.mode === "ACTIVATED_IMMEDIATELY") {
        toast.success(`${plan.name} activado! A sua loja já pode aceitar pagamentos online EMIS GPO.`);
        await reloadAll();
      } else if (res.paymentIntent && res.session) {
        setActiveModal({
          title: `Activar ${plan.name}`,
          subtitle: `Mensalidade ${formatAoaDecimal(plan.monthlyPriceFormatted, plan.currency)} · Comissão reduzida para ${plan.commissionPercent}% por venda paga.`,
          intent: res.paymentIntent,
          session: res.session,
        });
        await intents.reload();
      }
    } catch (err) {
      setActionError(err);
    } finally {
      setSubscribingKey(null);
    }
  }

  async function handleCancelGpo() {
    await cancelOrganizationGpo(org);
    toast.success("Serviço EMIS GPO desactivado nesta organização. O plano de gestão mantém-se inalterado.");
    await reloadAll();
  }

  const data = overview.data;
  const sub = data?.subscription ?? null;
  const gpoDeadline = evaluateGpoDeadline(sub);
  const summary = data?.ledgerSummary;

  const ledgerColumns: Column<MerchantLedgerEntry>[] = [
    {
      key: "date",
      header: "Data",
      cell: (r) => <span className="subtle mono">{formatDate(r.createdAt)}</span>,
    },
    {
      key: "order",
      header: "Encomenda",
      cell: (r) => (
        <Link href={`/o/${org}/orders/${r.orderId}`} className="mono" style={{ fontWeight: 600 }}>
          {r.orderPublicId ?? r.orderId.slice(0, 8)}
        </Link>
      ),
    },
    {
      key: "tier",
      header: "Escalão GPO",
      cell: (r) => (
        <span className="subtle">
          {r.gpoPlanKey} ({r.commissionPercent}%)
        </span>
      ),
    },
    {
      key: "gross",
      header: "Valor bruto",
      numeric: true,
      cell: (r) => <span className="mono">{formatAoaDecimal(r.grossAmount, r.currency)}</span>,
    },
    {
      key: "fee",
      header: "Taxa Na Pista",
      numeric: true,
      cell: (r) => <span className="mono subtle">− {formatAoaDecimal(r.platformFeeAmount, r.currency)}</span>,
    },
    {
      key: "net",
      header: "Líquido comerciante",
      numeric: true,
      cell: (r) => <strong className="mono">{formatAoaDecimal(r.merchantNetAmount, r.currency)}</strong>,
    },
    {
      key: "payout",
      header: "Liquidação",
      cell: (r) => {
        const info = statusInfo("payout", r.payoutStatus);
        return <Badge tone={info.tone}>{info.label}</Badge>;
      },
    },
  ];

  const intentColumns: Column<PaymentIntent>[] = [
    {
      key: "created",
      header: "Data",
      cell: (r) => <span className="subtle mono">{formatDate(r.createdAt)}</span>,
    },
    {
      key: "ref",
      header: "Referência EMIS",
      cell: (r) => <span className="mono">{r.saleReference}</span>,
    },
    {
      key: "purpose",
      header: "Finalidade",
      cell: (r) => <span>{purposeLabel(r.purpose)}</span>,
    },
    {
      key: "amount",
      header: "Montante",
      numeric: true,
      cell: (r) => <strong className="mono">{formatAoaDecimal(r.amount, r.currency)}</strong>,
    },
    {
      key: "status",
      header: "Estado",
      cell: (r) => {
        const info = statusInfo("payment_intent", r.status);
        return <Badge tone={info.tone}>{info.label}</Badge>;
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="Pagamentos online (EMIS GPO)"
        description="Recurso contratado à parte do plano de gestão para aceitar pagamentos via Multicaixa Express e QR Code na sua Loja Online. Quanto maior o pacote mensal GPO, menor a taxa descontada em cada venda."
        breadcrumbs={breadcrumbs}
        actions={
          <ButtonLink href={`/o/${org}/settings/plan`} variant="secondary">
            Ver plano de gestão
          </ButtonLink>
        }
      />

      {overview.error ? <ErrorNotice error={overview.error} onRetry={() => void overview.reload()} /> : null}
      {actionError ? <ErrorNotice error={actionError} /> : null}

      {data && !data.gatewayConfigured && (
        <Alert tone="warning" title="Terminal EMIS GPO ainda não configurado neste ambiente">
          Pode activar o escalão <strong>GPO Grátis (20%)</strong> imediatamente. Para abrir o ecrã de pagamento Multicaixa Express nos pacotes pagos (10k / 20k / 50k) e nas encomendas da loja, configure <code>NA_PISTA_GPO_FRAME_TOKEN</code> e <code>NA_PISTA_GPO_CALLBACK_SECRET</code> no servidor API.
        </Alert>
      )}

      {!canManage && (
        <Alert tone="info" title="Só leitura">
          Apenas Proprietários e Administradores podem activar, alterar ou cancelar o serviço EMIS GPO.
        </Alert>
      )}

      {/* Resumo Financeiro */}
      {overview.loading && !data ? (
        <Skeleton height={110} />
      ) : data ? (
        <div className="grid-4" style={{ marginBottom: 20 }}>
          <Stat
            label="Serviço EMIS GPO"
            value={
              sub ? (
                <span className="row" style={{ gap: 8 }}>
                  <span>{sub.gpoPlanName}</span>
                  <Badge tone={statusInfo("gpo_subscription", sub.status).tone}>
                    {statusInfo("gpo_subscription", sub.status).label}
                  </Badge>
                </span>
              ) : (
                "Não contratado"
              )
            }
            hint={sub?.isCurrentlyActive ? `Taxa actual: ${sub.commissionPercent}% por venda paga` : "Escolha um escalão abaixo"}
          />
          <Stat
            label="Vendas pagas (GPO)"
            value={formatAoaDecimal(summary?.totalGross ?? "0.00")}
            hint={`${summary?.paidOrdersCount ?? 0} encomenda(s) liquidada(s)`}
          />
          <Stat
            label="Comissões Na Pista"
            value={formatAoaDecimal(summary?.totalPlatformFees ?? "0.00")}
            hint="Descontadas automaticamente"
          />
          <Stat
            label="Líquido a receber"
            value={formatAoaDecimal(summary?.pendingPayoutNet ?? "0.00")}
            hint={`Total líquido acumulado: ${formatAoaDecimal(summary?.totalMerchantNet ?? "0.00")}`}
          />
        </div>
      ) : null}

      {/* Estado actual do add-on GPO */}
      {sub && (
        <Section title="Subscrição GPO actual">
          <div className="card stack">
            <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <div className="stack-sm" style={{ gap: 4 }}>
                <div className="row">
                  <strong style={{ fontSize: 16 }}>{sub.gpoPlanName}</strong>
                  <Badge tone={statusInfo("gpo_subscription", sub.status).tone}>
                    {statusInfo("gpo_subscription", sub.status).label}
                  </Badge>
                  {gpoDeadline && (
                    <Badge tone={gpoDeadline.tone === "info" ? "neutral" : gpoDeadline.tone}>{gpoDeadline.badgeText}</Badge>
                  )}
                </div>
                <span className="subtle" style={{ fontSize: 13 }}>
                  Taxa de processamento: <strong>{sub.commissionPercent}%</strong> sobre cada venda paga via Multicaixa Express / QR.
                </span>
              </div>
              {canManage && sub.status === "ACTIVE" && (
                <Button size="sm" variant="danger" onClick={() => setCanceling(true)}>
                  Desactivar GPO
                </Button>
              )}
            </div>
            <DetailList
              items={[
                { label: "Pacote GPO", value: <span className="mono">{sub.gpoPlanKey}</span> },
                { label: "Mensalidade", value: sub.monthlyPriceMinor === 0 ? "Grátis (0 Kz)" : formatAoaDecimal(sub.monthlyPriceFormatted, sub.currency) },
                { label: "Comissão por venda", value: `${sub.commissionPercent}%` },
                { label: "Activo desde", value: formatPtDate(sub.activatedAt) },
                {
                  label: "Prazo de renovação",
                  value: sub.currentPeriodEnd
                    ? `${formatPtDate(sub.currentPeriodEnd)}${gpoDeadline ? ` (${gpoDeadline.badgeText})` : ""}`
                    : "Sem expiração (escalão gratuito)",
                },
              ]}
            />
          </div>
        </Section>
      )}

      {/* 4 Escalões Comerciais GPO */}
      <Section
        title="Escalões EMIS GPO disponíveis"
        description="Independentes do seu plano de gestão (Trial, Pró ou Enterprise). Escolha o equilíbrio ideal entre mensalidade fixa e comissão por transacção."
      >
        {overview.loading && !data ? (
          <Skeleton height={190} />
        ) : !data || data.plans.length === 0 ? (
          <EmptyState title="Sem escalões GPO configurados" />
        ) : (
          <div className="grid-4">
            {data.plans.map((plan) => {
              const isCurrent = Boolean(sub?.isCurrentlyActive && sub.gpoPlanKey === plan.key);
              const isFree = plan.monthlyPriceMinor === 0;
              return (
                <article
                  key={plan.id}
                  className="card stack"
                  style={{
                    justifyContent: "space-between",
                    borderColor: isCurrent ? "var(--gold, #b8860b)" : undefined,
                  }}
                >
                  <div className="stack-sm">
                    <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                      <strong>{plan.name}</strong>
                      {isCurrent && <Badge tone="gold">Activo</Badge>}
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>
                      {isFree ? "0 Kz" : formatAoaDecimal(plan.monthlyPriceFormatted, plan.currency)}
                      <span className="subtle" style={{ fontSize: 12, fontWeight: 400 }}>
                        {isFree ? " / mês" : " / 30 dias"}
                      </span>
                    </div>
                    <div>
                      <Badge tone={plan.commissionPercent <= 10 ? "success" : "neutral"}>
                        {plan.commissionPercent}% por venda paga
                      </Badge>
                    </div>
                    {plan.description && (
                      <p className="muted" style={{ margin: "6px 0 0", fontSize: 13 }}>
                        {plan.description}
                      </p>
                    )}
                  </div>

                  {canManage && (
                    <Button
                      variant={isCurrent ? "secondary" : isFree ? "secondary" : "primary"}
                      loading={subscribingKey === plan.key}
                      disabled={subscribingKey !== null || (isCurrent && isFree)}
                      onClick={() => handleSelectTier(plan)}
                      style={{ width: "100%", justifyContent: "center" }}
                    >
                      {isCurrent
                        ? isFree
                          ? "Escalão actual"
                          : "Renovar via EMIS GPO"
                        : isFree
                          ? "Activar grátis (20%)"
                          : "Pagar e activar (EMIS GPO)"}
                    </Button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </Section>

      {/* Extracto de Vendas & Comissões (Domínio B) */}
      <Section
        title="Extracto de vendas online e comissões"
        description="Registo imutável de cada encomenda da Loja Online paga via EMIS GPO, com separação exacta entre taxa da plataforma e valor líquido do comerciante."
      >
        {ledger.error ? (
          <ErrorNotice error={ledger.error} onRetry={() => void ledger.reload()} />
        ) : (
          <DataTable
            columns={ledgerColumns}
            rows={ledger.data}
            rowKey={(r) => r.id}
            loading={ledger.loading}
            caption="Extracto de liquidações EMIS GPO"
            empty={{
              title: "Ainda não há vendas pagas via EMIS GPO",
              description: "Assim que um cliente finalizar e pagar uma encomenda online na Loja Online, o valor bruto, a taxa aplicada e o líquido aparecem aqui.",
            }}
          />
        )}
      </Section>

      {/* Histórico de Tentativas de Pagamento (Domínio A + B separados) */}
      <Section
        title="Histórico de intenções de pagamento"
        description="Inclui pagamentos de subscrição / add-on GPO (Domínio A) e pagamentos de encomendas de consumidores (Domínio B), claramente separados."
      >
        {intents.error ? (
          <ErrorNotice error={intents.error} onRetry={() => void intents.reload()} />
        ) : (
          <DataTable
            columns={intentColumns}
            rows={intents.data}
            rowKey={(r) => r.id}
            loading={intents.loading}
            caption="Intenções de pagamento EMIS GPO"
            empty={{
              title: "Sem intenções de pagamento registadas",
              description: "As tentativas de pagamento EMIS GPO desta organização serão listadas aqui.",
            }}
          />
        )}
      </Section>

      <ConfirmDialog
        open={canceling}
        onClose={() => setCanceling(false)}
        title="Desactivar pagamentos online EMIS GPO?"
        description="A sua Loja Online deixará de oferecer pagamento online Multicaixa Express / QR. As encomendas já pagas e o seu plano de gestão não são afectados."
        confirmLabel="Desactivar GPO"
        onConfirm={handleCancelGpo}
      />

      <GpoWebframeModal
        open={Boolean(activeModal)}
        organizationId={org}
        title={activeModal?.title ?? "Pagamento EMIS GPO"}
        subtitle={activeModal?.subtitle}
        intent={activeModal?.intent ?? null}
        session={activeModal?.session ?? null}
        onClose={() => setActiveModal(null)}
        onPaid={async () => {
          toast.success("Pagamento EMIS GPO confirmado! O novo escalão já está activo.");
          await reloadAll();
        }}
      />
    </div>
  );
}
