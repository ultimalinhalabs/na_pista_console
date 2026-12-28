"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { GpoWebframeModal } from "../../../../components/payments/GpoWebframeModal";
import { PageHeader, Section } from "../../../../components/patterns/Page";
import { Button, ButtonLink } from "../../../../components/ui/Button";
import { Badge, DataTable, DetailList, Stat, type Column } from "../../../../components/ui/Data";
import { Alert, EmptyState, ErrorNotice, PermissionDenied, Skeleton } from "../../../../components/ui/Feedback";
import { Field } from "../../../../components/ui/Form";
import { ConfirmDialog, Modal } from "../../../../components/ui/Overlay";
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
  const [ownGpoModalPlan, setOwnGpoModalPlan] = useState<GpoAddonPlan | null>(null);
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
  const ownGpo = data?.ownGpoIntegration ?? null;
  const gpoDeadline = evaluateGpoDeadline(sub);
  const summary = data?.ledgerSummary;
  const sharedPlans = (data?.plans ?? []).filter((p) => p.billingModel !== "ONE_TIME_INTEGRATION");
  const ownGpoPlan = (data?.plans ?? []).find((p) => p.billingModel === "ONE_TIME_INTEGRATION") ?? null;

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
        description="Recurso opcional e independente do plano de gestão. Pode aceitar pagamentos online via Multicaixa Express / QR (com o GPO do Na Pista ou integrando o seu próprio GPO), ou operar sem GPO recebendo encomendas directas para acerto posterior com o cliente."
        breadcrumbs={breadcrumbs}
        actions={
          <ButtonLink href={`/o/${org}/settings/plan`} variant="secondary">
            Ver plano de gestão
          </ButtonLink>
        }
      />

      {!sub?.isCurrentlyActive && !ownGpo && data && (
        <Alert tone="info" title="O módulo EMIS GPO é opcional">
          Sem um pacote GPO activo, a sua Loja Online continua a funcionar normalmente: os clientes enviam as encomendas e a sua empresa combina o pagamento directamente com o cliente.
        </Alert>
      )}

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

      {/* 4 Escalões Comerciais GPO Partilhado */}
      <Section
        title="Escalões EMIS GPO geridos pelo Na Pista"
        description="Comece em minutos sem contrato próprio com a EMIS. Independentes do seu plano de gestão (Trial, Pró ou Enterprise)."
      >
        {overview.loading && !data ? (
          <Skeleton height={190} />
        ) : sharedPlans.length === 0 ? (
          <EmptyState title="Sem escalões GPO configurados" />
        ) : (
          <div className="grid-4">
            {sharedPlans.map((plan) => {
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

      {/* Pacote de Integração de Terminal GPO Próprio (100.000,00 Kz · 0% Comissão · SLA 15 dias) */}
      {ownGpoPlan && (
        <Section
          title="Integrar o Seu Próprio EMIS GPO (0% comissão por venda)"
          description="Para empresas que já possuem autorização directa da EMIS e pretendem receber os pagamentos directamente na sua própria conta bancária."
        >
          <div className="card stack" style={{ borderColor: "var(--gold, #b8860b)" }}>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
              <div className="stack-sm" style={{ gap: 4, maxWidth: 680 }}>
                <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 17 }}>{ownGpoPlan.name}</strong>
                  <Badge tone="gold">Taxa única · {formatAoaDecimal(ownGpoPlan.monthlyPriceFormatted, ownGpoPlan.currency)}</Badge>
                  <Badge tone="success">0% comissão por venda</Badge>
                  <Badge tone="neutral">Prazo máx.: 15 dias</Badge>
                </div>
                <p className="muted" style={{ margin: "4px 0 0", fontSize: 13.5 }}>
                  A equipa técnica da <strong>Airton Alexandre, Lda - Prestação de Serviços</strong> integra o seu próprio terminal EMIS GPO na sua Loja Online em até <strong>15 dias</strong> após
                  confirmação do pagamento. <strong>Pré-requisito obrigatório:</strong> a sua empresa deve já possuir autorização oficial da EMIS
                  antes de efectuar o pagamento. Caso o prazo de 15 dias seja excedido por falta de autorização ou falha da empresa contratante,{" "}
                  <strong>não haverá reembolso</strong> e será necessário pagar novamente o serviço.
                </p>
              </div>
              {canManage &&
                (!ownGpo ||
                  ownGpo.status === "EXPIRED_NO_REFUND" ||
                  ownGpo.status === "AWAITING_PAYMENT" ||
                  ownGpo.isSlaOverdue) && (
                  <Button
                    variant="primary"
                    onClick={() => setOwnGpoModalPlan(ownGpoPlan)}
                    disabled={subscribingKey !== null}
                  >
                    {ownGpo?.status === "EXPIRED_NO_REFUND" || ownGpo?.isSlaOverdue
                      ? `Contratar novamente (${formatAoaDecimal(ownGpoPlan.monthlyPriceFormatted, ownGpoPlan.currency)})`
                      : `Contratar integração (${formatAoaDecimal(ownGpoPlan.monthlyPriceFormatted, ownGpoPlan.currency)})`}
                  </Button>
                )}
            </div>

            {ownGpo && (
              <div style={{ marginTop: 4 }}>
                {ownGpo.status === "ACTIVE" && (
                  <Alert tone="success" title="Terminal EMIS GPO Próprio activo!">
                    A sua Loja Online está a processar pagamentos directamente através do seu próprio terminal EMIS GPO, com{" "}
                    <strong>0% de comissão</strong> por venda. Activo desde {formatPtDate(ownGpo.activatedAt)}.
                  </Alert>
                )}
                {ownGpo.status === "IN_PROGRESS" && !ownGpo.isSlaOverdue && (
                  <Alert tone="info" title={`Integração em execução (Airton Alexandre, Lda) · Faltam ${ownGpo.slaDaysRemaining ?? 0} dia(s)`}>
                    Pagamento de <strong>{formatAoaDecimal(ownGpo.feeAmount, ownGpo.currency)}</strong> confirmado em{" "}
                    <strong>{formatPtDate(ownGpo.paidAt)}</strong>. Data limite do SLA de 15 dias:{" "}
                    <strong>{formatPtDate(ownGpo.slaDeadlineAt)}</strong>. Garanta o envio atempado das credenciais EMIS solicitadas pela nossa equipa.
                  </Alert>
                )}
                {ownGpo.status === "IN_PROGRESS" && ownGpo.isSlaOverdue && (
                  <Alert tone="danger" title="Prazo máximo de 15 dias excedido">
                    O prazo limite de <strong>{formatPtDate(ownGpo.slaDeadlineAt)}</strong> foi ultrapassado. Contacte o suporte ou inicie um novo
                    pedido de integração caso o atraso decorra de documentação/autorização EMIS pendente.
                  </Alert>
                )}
                {ownGpo.status === "AWAITING_PAYMENT" && (
                  <Alert tone="warning" title="A aguardar confirmação de pagamento (100.000,00 Kz)">
                    O pedido de integração GPO próprio foi registado, mas o prazo de 15 dias só inicia após confirmação oficial do pagamento pelo
                    servidor.
                  </Alert>
                )}
                {ownGpo.status === "EXPIRED_NO_REFUND" && (
                  <Alert tone="danger" title="Pedido anterior encerrado por incumprimento do prazo (sem reembolso)">
                    Encerrado em {formatPtDate(ownGpo.expiredAt)}.{" "}
                    {ownGpo.failureReason ? `Motivo registado: ${ownGpo.failureReason}. ` : ""}
                    De acordo com os termos aceites, não há reembolso — para avançar após obter a autorização da EMIS, contrate novamente o serviço.
                  </Alert>
                )}
              </div>
            )}
          </div>
        </Section>
      )}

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
          toast.success("Pagamento EMIS GPO confirmado! Actualizámos o estado do seu serviço.");
          await reloadAll();
        }}
      />

      {ownGpoModalPlan && (
        <OwnGpoContractModal
          organizationId={org}
          plan={ownGpoModalPlan}
          onClose={() => setOwnGpoModalPlan(null)}
          onStarted={async (res) => {
            setOwnGpoModalPlan(null);
            if (res.paymentIntent && res.session) {
              setActiveModal({
                title: `Pagar ${ownGpoModalPlan.name}`,
                subtitle: `Taxa única de ${formatAoaDecimal(ownGpoModalPlan.monthlyPriceFormatted, ownGpoModalPlan.currency)} · SLA máximo de 15 dias após confirmação.`,
                intent: res.paymentIntent,
                session: res.session,
              });
            }
            await reloadAll();
          }}
        />
      )}
    </div>
  );
}

function OwnGpoContractModal({
  organizationId,
  plan,
  onClose,
  onStarted,
}: {
  organizationId: string;
  plan: GpoAddonPlan;
  onClose: () => void;
  onStarted: (res: Awaited<ReturnType<typeof subscribeOrganizationGpo>>) => Promise<void>;
}) {
  const [confirmEmis, setConfirmEmis] = useState(false);
  const [acceptSla, setAcceptSla] = useState(false);
  const [emisRef, setEmisRef] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await subscribeOrganizationGpo(organizationId, plan.key, {
        confirmEmisAuthorization: confirmEmis,
        acceptNonRefundableSlaTerms: acceptSla,
        ...(emisRef.trim() ? { emisEntityReference: emisRef.trim() } : {}),
        ...(contactName.trim() ? { technicalContactName: contactName.trim() } : {}),
        ...(contactPhone.trim() ? { technicalContactPhone: contactPhone.trim() } : {}),
        ...(contactEmail.trim() ? { technicalContactEmail: contactEmail.trim() } : {}),
      });
      await onStarted(res);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={`Contratar ${plan.name} · ${formatAoaDecimal(plan.monthlyPriceFormatted, plan.currency)}`}
      description="Antes de prosseguir para o pagamento da taxa única de integração (0% comissão por venda), confirme os pré-requisitos obrigatórios da EMIS e os termos do prazo de 15 dias."
    >
      <form onSubmit={submit} className="stack">
        <Alert tone="warning" title="Atenção — Condições obrigatórias deste serviço">
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            <li>
              A sua empresa deve <strong>já possuir autorização oficial da EMIS</strong> para operar com terminal GPO próprio.
            </li>
            <li>
              A equipa da <strong>Airton Alexandre, Lda - Prestação de Serviços</strong> executa a integração técnica num prazo máximo de <strong>15 dias</strong> após a confirmação do pagamento.
            </li>
            <li>
              Se o prazo de 15 dias for excedido por falta de autorização da EMIS, credenciais ou outra falha da empresa contratante,{" "}
              <strong>não haverá reembolso</strong> e terá de pagar novamente o serviço (100.000,00 Kz).
            </li>
          </ul>
        </Alert>

        <div className="grid-2">
          <Field label="Referência / Entidade EMIS (opcional)" hint="Se já tiver número de processo ou entidade EMIS">
            <input
              id="own-gpo-ref"
              className="input"
              maxLength={120}
              value={emisRef}
              onChange={(e) => setEmisRef(e.target.value)}
              placeholder="Ex.: EMIS-2026-XXXX"
            />
          </Field>
          <Field label="Nome do responsável técnico/comercial">
            <input
              id="own-gpo-name"
              className="input"
              maxLength={120}
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Ex.: João Silva"
            />
          </Field>
        </div>

        <div className="grid-2">
          <Field label="Telefone de contacto">
            <input
              id="own-gpo-phone"
              className="input"
              maxLength={40}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+244 923 000 000"
            />
          </Field>
          <Field label="Email de contacto técnico">
            <input
              id="own-gpo-email"
              type="email"
              className="input"
              maxLength={254}
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="tecnico@empresa.ao"
            />
          </Field>
        </div>

        <div className="stack-sm" style={{ padding: 12, border: "1px solid var(--np-border)", borderRadius: 8 }}>
          <label className="checkbox-row">
            <input type="checkbox" checked={confirmEmis} onChange={(e) => setConfirmEmis(e.target.checked)} />
            <span>
              <strong>Garanto previamente</strong> que a minha empresa já possui autorização formal da EMIS para integração de Gateway de Pagamentos
              Online (GPO).
            </span>
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={acceptSla} onChange={(e) => setAcceptSla(e.target.checked)} />
            <span>
              <strong>Aceito expressamente</strong> o prazo máximo de 15 dias e que, em caso de incumprimento ou atraso imputável à empresa
              contratante, <strong>não haverá lugar a reembolso</strong>, sendo necessário pagar novamente pelo serviço.
            </span>
          </label>
        </div>

        {error ? <ErrorNotice error={error} /> : null}

        <div className="modal-footer">
          <Button onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!confirmEmis || !acceptSla}>
            Pagar {formatAoaDecimal(plan.monthlyPriceFormatted, plan.currency)} via EMIS GPO
          </Button>
        </div>
      </form>
    </Modal>
  );
}
