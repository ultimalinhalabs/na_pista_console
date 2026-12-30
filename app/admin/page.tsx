"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { SESSION_EXPIRED_EVENT } from "../../lib/api/errors";
import { useSession } from "../../lib/session/SessionContext";
import {
  activateAdminOwnGpoIntegration,
  createAdminPlan,
  expireAdminOwnGpoIntegration,
  getAdminPaymentsOverview,
  listAdminEntitlementDefinitions,
  listAdminGpoPlans,
  listAdminOrganizations,
  listAdminOwnGpoIntegrations,
  listAdminPlans,
  transitionAdminSubscription,
  updateAdminGpoPlan,
  updateAdminOrganizationStatus,
  updateAdminPlan,
  type AdminEntitlementDefinition,
  type AdminOrganizationSummary,
} from "../../lib/api/admin";
import { formatAoaDecimal, type GpoAddonPlan, type OwnGpoIntegration } from "../../lib/api/payments";
import {
  getAdminNotificationsOverview,
  notificationEventLabel,
  notificationProviderLabel,
  retryAdminNotificationMessage,
  sendAdminPlatformTestEmail,
  type DispatchOutcome,
} from "../../lib/api/notifications";
import type { Plan, PlanEntitlement, SubscriptionStatus } from "../../lib/api/subscriptions";
import { entitlementLabel, entitlementShortLabel, formatPlanPrice, splitEntitlements } from "../../lib/entitlementLabels";
import { businessModelShortLabel } from "../../lib/businessModel";
import { useAsync } from "../../lib/useAsync";
import { statusInfo } from "../../lib/status";
import { PageHeader, Section } from "../../components/patterns/Page";
import { Badge, DataTable, Stat } from "../../components/ui/Data";
import { Alert, ErrorNotice, PermissionDenied, Skeleton } from "../../components/ui/Feedback";
import { Button } from "../../components/ui/Button";
import { Field, SearchInput } from "../../components/ui/Form";
import { ConfirmDialog, Modal } from "../../components/ui/Overlay";
import { ToastProvider, useToast } from "../../components/ui/Toast";

const SUBSCRIPTION_STATUS_OPTIONS: SubscriptionStatus[] = [
  "ACTIVE",
  "TRIALING",
  "PENDING",
  "PAST_DUE",
  "SUSPENDED",
  "CANCELED",
  "EXPIRED",
];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return iso.slice(0, 10);
}

export default function PlatformAdminPage() {
  return (
    <ToastProvider>
      <PlatformAdminContent />
    </ToastProvider>
  );
}

function PlatformAdminContent() {
  const { loading, authenticated, identity, signOut } = useSession();
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<"organizations" | "plans" | "gpo" | "notifications">("organizations");
  const [orgQuery, setOrgQuery] = useState("");
  const [adminTestEmail, setAdminTestEmail] = useState("");
  const [sendingAdminTest, setSendingAdminTest] = useState(false);
  const [adminTestResult, setAdminTestResult] = useState<DispatchOutcome | null>(null);
  const [adminTestError, setAdminTestError] = useState<unknown>(null);
  const [retryingMessageId, setRetryingMessageId] = useState<string | null>(null);

  const [editingPlan, setEditingPlan] = useState<Plan | "new" | null>(null);
  const [editingGpoPlan, setEditingGpoPlan] = useState<GpoAddonPlan | null>(null);
  const [activatingOwnGpo, setActivatingOwnGpo] = useState<OwnGpoIntegration | null>(null);
  const [expiringOwnGpo, setExpiringOwnGpo] = useState<OwnGpoIntegration | null>(null);
  const [managingOrg, setManagingOrg] = useState<AdminOrganizationSummary | null>(null);
  const [statusTarget, setStatusTarget] = useState<{ org: AdminOrganizationSummary; nextStatus: "ACTIVE" | "SUSPENDED" } | null>(null);
  const [statusReason, setStatusReason] = useState("");

  useEffect(() => {
    if (!loading && !authenticated) router.replace("/login");
  }, [loading, authenticated, router]);

  useEffect(() => {
    async function onExpired() {
      await signOut();
      router.replace("/login?expired=1");
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [signOut, router]);

  const isAdmin = Boolean(authenticated && identity?.isPlatformAdmin);

  const definitions = useAsync(() => listAdminEntitlementDefinitions(), [], { enabled: isAdmin });
  const plans = useAsync(() => listAdminPlans(), [], { enabled: isAdmin });
  const organizations = useAsync(() => listAdminOrganizations(), [], { enabled: isAdmin });
  const gpoPlans = useAsync(() => listAdminGpoPlans(), [], { enabled: isAdmin });
  const ownGpoIntegrations = useAsync(() => listAdminOwnGpoIntegrations(), [], { enabled: isAdmin });
  const paymentsOverview = useAsync(() => getAdminPaymentsOverview(), [], { enabled: isAdmin });
  const notificationsOverview = useAsync(() => getAdminNotificationsOverview(), [], { enabled: isAdmin });

  useEffect(() => {
    const defaultAlert = notificationsOverview.data?.platformAlertEmails[0];
    if (defaultAlert && !adminTestEmail) {
      setAdminTestEmail(defaultAlert);
    }
  }, [notificationsOverview.data, adminTestEmail]);

  const filteredOrganizations = useMemo(() => {
    const list = organizations.data ?? [];
    const q = orgQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.slug.toLowerCase().includes(q) ||
        (o.subscription?.planName.toLowerCase().includes(q) ?? false),
    );
  }, [organizations.data, orgQuery]);

  if (loading) {
    return (
      <main className="container" role="status" aria-live="polite">
        <span className="sr-only">A carregar…</span>
        <Skeleton width={240} height={24} />
      </main>
    );
  }
  if (!authenticated || !identity) return null;

  if (!identity.isPlatformAdmin) {
    return (
      <main className="container" style={{ maxWidth: 760 }}>
        <div className="row" style={{ marginBottom: "var(--np-space-6)" }}>
          <Link href="/" className="brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/mark-sm.png" alt="" width={22} height={26} />
            Na Pista
          </Link>
          <span className="spacer" />
          <Button size="sm" onClick={signOut}>
            Sair
          </Button>
        </div>
        <PermissionDenied action="Esta área é restrita a administradores internos da plataforma Na Pista (PLATFORM_ADMIN)." />
        <div style={{ textAlign: "center", marginTop: "var(--np-space-4)" }}>
          <Link href="/">Voltar às tuas organizações</Link>
        </div>
      </main>
    );
  }

  const orgList = organizations.data ?? [];
  const planList = plans.data ?? [];
  const gpoPlanList = gpoPlans.data ?? [];
  const notifData = notificationsOverview.data;
  const queuedNotifCount =
    (notifData?.statusCounts?.RETRY_SCHEDULED ?? 0) +
    (notifData?.statusCounts?.DEAD_LETTER ?? 0) +
    (notifData?.statusCounts?.FAILED ?? 0);
  const activeSubs = orgList.filter((o) => o.subscription && (o.subscription.status === "ACTIVE" || o.subscription.status === "TRIALING")).length;
  const pendingSubs = orgList.filter((o) => o.subscription?.status === "PENDING").length;

  async function handleAdminSendTestEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!adminTestEmail.trim()) return;
    setSendingAdminTest(true);
    setAdminTestError(null);
    setAdminTestResult(null);
    try {
      const outcome = await sendAdminPlatformTestEmail(adminTestEmail.trim());
      setAdminTestResult(outcome);
      await notificationsOverview.reload();
      if (outcome.status === "SENT") {
        toast.success(`Email de teste enviado via ${notificationProviderLabel(outcome.providerUsed)}.`);
      } else {
        toast.info("Email de teste colocado na fila de reenvio — consulte o estado abaixo.");
      }
    } catch (err) {
      setAdminTestError(err);
    } finally {
      setSendingAdminTest(false);
    }
  }

  async function handleRetryNotification(messageId: string) {
    setRetryingMessageId(messageId);
    try {
      const outcome = await retryAdminNotificationMessage(messageId);
      await notificationsOverview.reload();
      if (outcome.status === "SENT") {
        toast.success(`Notificação reenviada com sucesso via ${notificationProviderLabel(outcome.providerUsed)}.`);
      } else {
        toast.info(`Tentativa registada — estado actual: ${statusInfo("notification", outcome.status).label}.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível reenviar a notificação.");
    } finally {
      setRetryingMessageId(null);
    }
  }

  return (
    <main className="container" style={{ maxWidth: 1160 }}>
      <div className="row" style={{ marginBottom: "var(--np-space-5)" }}>
        <Link href="/" className="brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/mark-sm.png" alt="" width={22} height={26} />
          Na Pista
        </Link>
        <Badge tone="gold">Administração da Plataforma</Badge>
        <span className="spacer" />
        <Link href="/" className="muted" style={{ fontSize: 13 }}>
          As minhas organizações
        </Link>
        <span className="subtle truncate" style={{ maxWidth: 220 }}>
          {identity.email}
        </span>
        <Button size="sm" onClick={signOut}>
          Sair
        </Button>
      </div>

      <PageHeader
        title="Administração da Plataforma"
        description="Gere pacotes comerciais, módulos disponíveis do sistema, estados de subscrição e organizações no Na Pista. Todas as alterações são auditadas no servidor."
        actions={
          <Button variant="primary" onClick={() => setEditingPlan("new")}>
            + Novo pacote
          </Button>
        }
      />

      <div className="grid-4" style={{ marginBottom: "var(--np-space-6)" }}>
        <Stat label="Organizações" value={organizations.data ? String(orgList.length) : "…"} />
        <Stat label="Subscrições activas" value={organizations.data ? String(activeSubs) : "…"} hint="Activas + período experimental" />
        <Stat label="Pendentes de activação" value={organizations.data ? String(pendingSubs) : "…"} hint="A aguardar activação/pagamento" />
        <Stat label="Pacotes configurados" value={plans.data ? String(planList.length) : "…"} hint={`${planList.filter((p) => p.isPublic && p.status === "ACTIVE").length} públicos`} />
      </div>

      <div className="tabs" role="tablist" aria-label="Secções de administração">
        <button type="button" role="tab" className="tab" aria-selected={tab === "organizations"} onClick={() => setTab("organizations")}>
          Organizações e Subscrições ({orgList.length})
        </button>
        <button type="button" role="tab" className="tab" aria-selected={tab === "plans"} onClick={() => setTab("plans")}>
          Pacotes e Módulos ({planList.length})
        </button>
        <button type="button" role="tab" className="tab" aria-selected={tab === "gpo"} onClick={() => setTab("gpo")}>
          Pagamentos EMIS GPO ({gpoPlanList.length})
        </button>
        <button type="button" role="tab" className="tab" aria-selected={tab === "notifications"} onClick={() => setTab("notifications")}>
          Notificações{queuedNotifCount > 0 ? ` (${queuedNotifCount})` : ""}
        </button>
      </div>

      {tab === "organizations" ? (
        <Section
          title="Organizações registadas"
          description="Activa subscrições pendentes, altera o pacote/módulos de qualquer empresa ou suspende/reactiva o acesso."
          actions={<SearchInput label="Filtrar organizações…" value={orgQuery} onChange={(e) => setOrgQuery(e.target.value)} />}
        >
          {organizations.error ? (
            <ErrorNotice error={organizations.error} />
          ) : (
            <DataTable
              rows={organizations.data ? filteredOrganizations : null}
              rowKey={(o) => o.id}
              empty={{ title: "Nenhuma organização encontrada." }}
              columns={[
                {
                  key: "name",
                  header: "Organização",
                  wrap: true,
                  cell: (o) => (
                    <div className="stack-sm" style={{ gap: 2 }}>
                      <div className="row" style={{ gap: 6 }}>
                        <strong>{o.name}</strong>
                        {o.businessModel && <Badge tone="neutral">{businessModelShortLabel(o.businessModel)}</Badge>}
                      </div>
                      <code className="mono subtle" style={{ fontSize: 12 }}>
                        {o.slug}
                      </code>
                    </div>
                  ),
                },
                {
                  key: "status",
                  header: "Estado",
                  cell: (o) => <Badge tone={statusInfo("organization", o.status).tone}>{statusInfo("organization", o.status).label}</Badge>,
                },
                {
                  key: "members",
                  header: "Membros",
                  numeric: true,
                  cell: (o) => o.activeMemberCount,
                },
                {
                  key: "subscription",
                  header: "Subscrição",
                  wrap: true,
                  cell: (o) =>
                    o.subscription ? (
                      <div className="stack-sm" style={{ gap: 4 }}>
                        <div className="row">
                          <span>{o.subscription.planName}</span>
                          <Badge tone={statusInfo("subscription", o.subscription.status).tone}>
                            {statusInfo("subscription", o.subscription.status).label}
                          </Badge>
                        </div>
                        {(o.subscription.currentPeriodEnd || o.subscription.trialEndsAt) && (
                          <span className="subtle" style={{ fontSize: 12 }}>
                            Até {formatDate(o.subscription.currentPeriodEnd ?? o.subscription.trialEndsAt)}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="subtle">Sem subscrição</span>
                    ),
                },
                {
                  key: "modules",
                  header: "Módulos activos",
                  wrap: true,
                  cell: (o) => {
                    const active = (["catalog", "orders", "customers", "services"] as const).filter((k) => o.modules[k]);
                    if (active.length === 0) return <span className="subtle">nenhum</span>;
                    return (
                      <span className="row">
                        {active.map((k) => (
                          <Badge key={k} tone="success">
                            {entitlementShortLabel(`${k}.enabled`)}
                          </Badge>
                        ))}
                      </span>
                    );
                  },
                },
                {
                  key: "actions",
                  header: "Acções",
                  srHeader: true,
                  cell: (o) => (
                    <span className="row">
                      <Button size="sm" variant="primary" onClick={() => setManagingOrg(o)}>
                        Gerir subscrição
                      </Button>
                      {o.status === "ACTIVE" ? (
                        <Button size="sm" variant="danger" onClick={() => setStatusTarget({ org: o, nextStatus: "SUSPENDED" })}>
                          Suspender
                        </Button>
                      ) : o.status === "SUSPENDED" ? (
                        <Button size="sm" onClick={() => setStatusTarget({ org: o, nextStatus: "ACTIVE" })}>
                          Reactivar
                        </Button>
                      ) : null}
                    </span>
                  ),
                },
              ]}
            />
          )}
        </Section>
      ) : tab === "plans" ? (
        <>
          <Section
            title="Pacotes comerciais e de teste"
            description="Define quais os módulos e limites incluídos em cada pacote. Alterar um pacote aplica-se a novas subscrições e transições de plano (snapshots activos existentes permanecem intactos)."
          >
            {plans.error ? (
              <ErrorNotice error={plans.error} />
            ) : (
              <DataTable
                rows={plans.data}
                rowKey={(p) => p.id}
                empty={{
                  title: "Ainda não existem pacotes configurados.",
                  description: "Cria o primeiro pacote para que os comerciantes possam aderir ao catálogo, pedidos ou serviços.",
                  action: (
                    <Button variant="primary" onClick={() => setEditingPlan("new")}>
                      Criar primeiro pacote
                    </Button>
                  ),
                }}
                columns={[
                  {
                    key: "name",
                    header: "Pacote",
                    wrap: true,
                    cell: (p) => (
                      <div className="stack-sm" style={{ gap: 2 }}>
                        <strong>{p.name}</strong>
                        <code className="mono subtle" style={{ fontSize: 12 }}>
                          {p.key}
                        </code>
                      </div>
                    ),
                  },
                  {
                    key: "status",
                    header: "Estado",
                    cell: (p) => (
                      <span className="row">
                        <Badge tone={statusInfo("catalog", p.status).tone}>{statusInfo("catalog", p.status).label}</Badge>
                        <Badge tone={p.isPublic ? "gold" : "neutral"}>{p.isPublic ? "Público" : "Privado"}</Badge>
                      </span>
                    ),
                  },
                  {
                    key: "price",
                    header: "Preço / Período",
                    wrap: true,
                    cell: (p) => (
                      <div className="stack-sm" style={{ gap: 2 }}>
                        <span>{formatPlanPrice(p.priceMinor, p.currency, p.billingPeriodDays)}</span>
                        {p.trialDays > 0 && <span className="subtle" style={{ fontSize: 12 }}>Trial: {p.trialDays} dias</span>}
                      </div>
                    ),
                  },
                  {
                    key: "entitlements",
                    header: "Módulos e limites",
                    wrap: true,
                    cell: (p) => {
                      const { modules, limits } = splitEntitlements(p.entitlements);
                      return (
                        <div className="stack-sm" style={{ gap: 4 }}>
                          <div className="row">
                            {modules
                              .filter((m) => m.value === true)
                              .map((m) => (
                                <Badge key={m.key} tone="success">
                                  {entitlementShortLabel(m.key)}
                                </Badge>
                              ))}
                          </div>
                          {limits.length > 0 && (
                            <span className="subtle" style={{ fontSize: 12 }}>
                              {limits.map((l) => `${entitlementShortLabel(l.key)}: ${l.value}`).join(" · ")}
                            </span>
                          )}
                        </div>
                      );
                    },
                  },
                  {
                    key: "actions",
                    header: "Acções",
                    srHeader: true,
                    cell: (p) => (
                      <Button size="sm" onClick={() => setEditingPlan(p)}>
                        Editar
                      </Button>
                    ),
                  },
                ]}
              />
            )}
          </Section>

          <Section title="Catálogo de módulos e direitos do sistema" description="Definições oficiais reconhecidas pelo servidor Na Pista para compor pacotes.">
            {definitions.error ? (
              <ErrorNotice error={definitions.error} />
            ) : (
              <DataTable
                rows={definitions.data}
                rowKey={(d) => d.key}
                columns={[
                  {
                    key: "key",
                    header: "Direito",
                    cell: (d) => (
                      <div className="stack-sm" style={{ gap: 2 }}>
                        <strong>{entitlementLabel(d.key)}</strong>
                        <code className="mono subtle" style={{ fontSize: 12 }}>
                          {d.key}
                        </code>
                      </div>
                    ),
                  },
                  { key: "type", header: "Tipo", cell: (d) => <Badge>{d.valueType === "BOOLEAN" ? "Módulo (on/off)" : "Limite numérico"}</Badge> },
                  {
                    key: "requires",
                    header: "Dependências",
                    cell: (d) =>
                      d.requires.length > 0 ? (
                        d.requires.map((r) => (
                          <code key={r} className="mono" style={{ marginRight: 6 }}>
                            {r}
                          </code>
                        ))
                      ) : (
                        <span className="subtle">—</span>
                      ),
                  },
                  { key: "desc", header: "Descrição", wrap: true, cell: (d) => <span className="muted">{d.description}</span> },
                ]}
              />
            )}
          </Section>
        </>
      ) : null}

      {tab === "gpo" && (
        <>
          <Section
            title="Estado global de pagamentos EMIS GPO"
            description="Separação entre receita da plataforma (subscrições e add-ons GPO — Domínio A) e vendas dos comerciantes com comissão automática (Domínio B)."
          >
            {paymentsOverview.error ? (
              <ErrorNotice error={paymentsOverview.error} />
            ) : (
              <div className="grid-4">
                <Stat
                  label="Gateway EMIS GPO"
                  value={
                    paymentsOverview.data ? (
                      <Badge tone={paymentsOverview.data.gatewayConfigured ? "success" : "warning"}>
                        {paymentsOverview.data.gatewayConfigured ? "Configurado" : "Aguarda token"}
                      </Badge>
                    ) : (
                      "…"
                    )
                  }
                  hint={paymentsOverview.data?.gatewayConfigured ? "NA_PISTA_GPO_FRAME_TOKEN activo" : "Definir NA_PISTA_GPO_FRAME_TOKEN"}
                />
                <Stat
                  label="Lojas com GPO activo"
                  value={
                    paymentsOverview.data
                      ? String(paymentsOverview.data.activeGpoOrganizationsByTier.reduce((s, r) => s + r.activeCount, 0))
                      : "…"
                  }
                  hint={
                    paymentsOverview.data && paymentsOverview.data.activeGpoOrganizationsByTier.length > 0
                      ? paymentsOverview.data.activeGpoOrganizationsByTier.map((r) => `${r.gpoPlanKey}: ${r.activeCount}`).join(" · ")
                      : "Nenhuma loja activa ainda"
                  }
                />
                <Stat
                  label="Volume comércio (GPO)"
                  value={paymentsOverview.data ? formatAoaDecimal(paymentsOverview.data.commerceLedgerTotals.totalGross) : "…"}
                  hint={
                    paymentsOverview.data
                      ? `Líquido comerciantes: ${formatAoaDecimal(paymentsOverview.data.commerceLedgerTotals.totalMerchantNet)}`
                      : undefined
                  }
                />
                <Stat
                  label="Comissões Na Pista"
                  value={paymentsOverview.data ? formatAoaDecimal(paymentsOverview.data.commerceLedgerTotals.totalPlatformFees) : "…"}
                  hint="Total retido sobre vendas pagas"
                />
              </div>
            )}
          </Section>

          <Section
            title="Escalões comerciais EMIS GPO (Add-on)"
            description="Pacotes contratados à parte pelos comerciantes para aceitar pagamentos online via Multicaixa Express / QR na Loja Online. Quanto maior a mensalidade, menor a taxa por venda."
          >
            {gpoPlans.error ? (
              <ErrorNotice error={gpoPlans.error} />
            ) : (
              <DataTable
                rows={gpoPlans.data}
                rowKey={(p) => p.id}
                empty={{ title: "Nenhum escalão EMIS GPO configurado." }}
                columns={[
                  {
                    key: "name",
                    header: "Escalão GPO",
                    wrap: true,
                    cell: (p) => (
                      <div className="stack-sm" style={{ gap: 2 }}>
                        <strong>{p.name}</strong>
                        <code className="mono subtle" style={{ fontSize: 12 }}>
                          {p.key}
                        </code>
                      </div>
                    ),
                  },
                  {
                    key: "status",
                    header: "Estado",
                    cell: (p) => <Badge tone={statusInfo("catalog", p.status).tone}>{statusInfo("catalog", p.status).label}</Badge>,
                  },
                  {
                    key: "monthly",
                    header: "Valor / Modelo",
                    numeric: true,
                    cell: (p) => (
                      <span className="mono">
                        {p.billingModel === "ONE_TIME_INTEGRATION"
                          ? `${formatAoaDecimal(p.monthlyPriceFormatted, p.currency)} (Taxa única · 15d)`
                          : p.monthlyPriceMinor === 0
                            ? "0,00 Kz (Grátis)"
                            : `${formatAoaDecimal(p.monthlyPriceFormatted, p.currency)} / ${p.billingPeriodDays ?? 30}d`}
                      </span>
                    ),
                  },
                  {
                    key: "commission",
                    header: "Taxa por venda",
                    numeric: true,
                    cell: (p) => (
                      <Badge tone={p.commissionPercent <= 10 ? "success" : "gold"}>
                        {p.commissionPercent}% ({p.commissionRateBps} bps)
                      </Badge>
                    ),
                  },
                  {
                    key: "description",
                    header: "Descrição",
                    wrap: true,
                    cell: (p) => <span className="muted">{p.description ?? "—"}</span>,
                  },
                  {
                    key: "actions",
                    header: "Acções",
                    srHeader: true,
                    cell: (p) => (
                      <Button size="sm" onClick={() => setEditingGpoPlan(p)}>
                        Editar
                      </Button>
                    ),
                  },
                ]}
              />
            )}
          </Section>

          <Section
            title="Pedidos de Integração GPO Próprio (100.000 Kz · Prazo 15 dias)"
            description="Empresas que contrataram a integração do seu próprio terminal EMIS GPO (0% comissão por venda). Configure as credenciais encriptadas dentro do prazo de 15 dias ou encerre sem reembolso em caso de incumprimento da empresa contratante."
          >
            {ownGpoIntegrations.error ? (
              <ErrorNotice error={ownGpoIntegrations.error} onRetry={() => void ownGpoIntegrations.reload()} />
            ) : (
              <DataTable
                rows={ownGpoIntegrations.data}
                rowKey={(r) => r.id}
                empty={{ title: "Nenhum pedido de integração GPO próprio registado ainda." }}
                columns={[
                  {
                    key: "org",
                    header: "Organização",
                    wrap: true,
                    cell: (r) => (
                      <div className="stack-sm" style={{ gap: 2 }}>
                        <strong>{r.organizationName ?? r.organizationId.slice(0, 8)}</strong>
                        {r.emisEntityReference && <span className="subtle mono" style={{ fontSize: 12 }}>Ref. EMIS: {r.emisEntityReference}</span>}
                        {r.technicalContactPhone && <span className="subtle" style={{ fontSize: 12 }}>{r.technicalContactName ? `${r.technicalContactName} · ` : ""}{r.technicalContactPhone}</span>}
                      </div>
                    ),
                  },
                  {
                    key: "status",
                    header: "Estado",
                    cell: (r) => {
                      const map: Record<OwnGpoIntegration["status"], { label: string; tone: "success" | "warning" | "danger" | "neutral" | "gold" }> = {
                        AWAITING_PAYMENT: { label: "Aguarda pagamento", tone: "warning" },
                        IN_PROGRESS: { label: r.isSlaOverdue ? "Em curso (SLA vencido)" : "Em integração", tone: r.isSlaOverdue ? "danger" : "gold" },
                        ACTIVE: { label: "GPO Próprio Activo", tone: "success" },
                        EXPIRED_NO_REFUND: { label: "Expirado s/ reembolso", tone: "danger" },
                        SUSPENDED: { label: "Suspenso", tone: "neutral" },
                      };
                      const info = map[r.status];
                      return <Badge tone={info.tone}>{info.label}</Badge>;
                    },
                  },
                  {
                    key: "sla",
                    header: "Prazo (15 dias)",
                    cell: (r) => (
                      <div className="stack-sm" style={{ gap: 2 }}>
                        <span className="mono">{r.slaDeadlineAt ? formatDate(r.slaDeadlineAt) : "—"}</span>
                        {r.slaDaysRemaining !== null && r.status === "IN_PROGRESS" && (
                          <span className="subtle" style={{ fontSize: 12 }}>
                            {r.slaDaysRemaining < 0 ? `Vencido há ${Math.abs(r.slaDaysRemaining)}d` : `Faltam ${r.slaDaysRemaining}d`}
                          </span>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: "creds",
                    header: "Credenciais",
                    cell: (r) => (
                      <Badge tone={r.credentialsConfigured ? "success" : "neutral"}>
                        {r.credentialsConfigured ? "Encriptadas" : "Pendentes"}
                      </Badge>
                    ),
                  },
                  {
                    key: "actions",
                    header: "Acções",
                    srHeader: true,
                    cell: (r) => (
                      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                        {(r.status === "IN_PROGRESS" || r.status === "SUSPENDED" || r.status === "ACTIVE") && (
                          <Button size="sm" variant="primary" onClick={() => setActivatingOwnGpo(r)}>
                            {r.status === "ACTIVE" ? "Actualizar credenciais" : "Configurar & Activar"}
                          </Button>
                        )}
                        {(r.status === "IN_PROGRESS" || r.status === "AWAITING_PAYMENT") && (
                          <Button size="sm" variant="danger" onClick={() => setExpiringOwnGpo(r)}>
                            Encerrar s/ reembolso
                          </Button>
                        )}
                      </div>
                    ),
                  },
                ]}
              />
            )}
          </Section>
        </>
      )}

      {tab === "notifications" && (
        <>
          <Section
            title="Motor de Notificações (Brevo ⇄ SMTP)"
            description="Monitorização em tempo real do limite diário gratuito da Brevo (300/dia com comutação suave aos 260 e reserva de 40 para alertas críticos) e cobertura automática por SMTP."
            actions={
              <Button size="sm" onClick={() => void notificationsOverview.reload()}>
                Actualizar
              </Button>
            }
          >
            {notificationsOverview.error ? (
              <ErrorNotice error={notificationsOverview.error} onRetry={() => void notificationsOverview.reload()} />
            ) : !notifData ? (
              <Skeleton height={120} />
            ) : (
              <div className="stack">
                <div className="grid-4">
                  <Stat
                    label="Brevo (Primário)"
                    value={
                      <span className="row" style={{ gap: 8 }}>
                        <span>
                          {notifData.brevo.sentToday} / {notifData.brevo.dailyLimit}
                        </span>
                        <Badge tone={notifData.brevo.configured ? "success" : "warning"}>
                          {notifData.brevo.configured ? "Configurado" : "Pendente"}
                        </Badge>
                      </span>
                    }
                    hint={`Corte suave: ${notifData.brevo.softLimit} · Reserva crítica: ${notifData.brevo.dailyLimit - notifData.brevo.softLimit}`}
                  />
                  <Stat
                    label="SMTP Plataforma (Cobertura)"
                    value={
                      <span className="row" style={{ gap: 8 }}>
                        <span>{notifData.platformSmtp.sentToday} hoje</span>
                        <Badge tone={notifData.platformSmtp.configured ? "success" : "warning"}>
                          {notifData.platformSmtp.configured ? "Configurado" : "Pendente"}
                        </Badge>
                      </span>
                    }
                    hint={notifData.platformSmtp.host ?? "Definir NA_PISTA_SMTP_*"}
                  />
                  <Stat
                    label="Failovers Hoje"
                    value={String(notifData.platformSmtp.failoversToday)}
                    hint="Comutações automáticas Brevo ⇄ SMTP"
                  />
                  <Stat
                    label="Fila / Falhas"
                    value={String(queuedNotifCount)}
                    hint={`${notifData.statusCounts.SENT ?? 0} entregues · ${notifData.statusCounts.DEAD_LETTER ?? 0} em dead-letter`}
                  />
                </div>

                <div className="card stack-sm">
                  <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                    <div>
                      <strong>Quota diária Brevo ({notifData.usageDate} UTC)</strong>
                      <span className="subtle" style={{ display: "block", fontSize: 12 }}>
                        Primário activo: <code className="mono">{notifData.primaryProvider.toUpperCase()}</code> · Alertas internos:{" "}
                        <code className="mono">{notifData.platformAlertEmails.join(", ")}</code>
                      </span>
                    </div>
                    <Badge
                      tone={
                        notifData.brevo.sentToday >= notifData.brevo.dailyLimit
                          ? "danger"
                          : notifData.brevo.sentToday >= notifData.brevo.softLimit
                            ? "warning"
                            : "success"
                      }
                    >
                      {notifData.brevo.sentToday >= notifData.brevo.dailyLimit
                        ? "Quota Brevo esgotada (SMTP activo)"
                        : notifData.brevo.sentToday >= notifData.brevo.softLimit
                          ? "Modo reserva crítica (tráfego normal no SMTP)"
                          : `${notifData.brevo.remainingBeforeSoftLimit} envios até corte suave`}
                    </Badge>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Utilização diária Brevo"
                    aria-valuenow={notifData.brevo.sentToday}
                    aria-valuemin={0}
                    aria-valuemax={notifData.brevo.dailyLimit}
                    style={{
                      width: "100%",
                      height: 10,
                      borderRadius: 999,
                      background: "var(--np-border)",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.min(100, Math.round((notifData.brevo.sentToday / Math.max(1, notifData.brevo.dailyLimit)) * 100))}%`,
                        height: "100%",
                        background:
                          notifData.brevo.sentToday >= notifData.brevo.dailyLimit
                            ? "var(--np-danger)"
                            : notifData.brevo.sentToday >= notifData.brevo.softLimit
                              ? "var(--np-warning)"
                              : "var(--np-success)",
                        transition: "width 0.25s ease",
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </Section>

          <Section
            title="Testar entrega da plataforma"
            description="Dispara um email real de diagnóstico através do router Brevo ⇄ SMTP e actualiza o monitor acima."
          >
            <form className="card stack" onSubmit={handleAdminSendTestEmail}>
              <div className="row" style={{ alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
                <div style={{ flex: "1 1 280px" }}>
                  <Field label="Destinatário de teste">
                    <input
                      id="admin-notif-test-email"
                      type="email"
                      className="input"
                      required
                      value={adminTestEmail}
                      onChange={(e) => setAdminTestEmail(e.target.value)}
                      placeholder="napista.ao@gmail.com"
                    />
                  </Field>
                </div>
                <div style={{ marginBottom: "var(--np-space-4)" }}>
                  <Button type="submit" variant="primary" loading={sendingAdminTest} disabled={!adminTestEmail.trim()}>
                    Enviar email de teste
                  </Button>
                </div>
              </div>
              {adminTestError ? <ErrorNotice error={adminTestError} /> : null}
              {adminTestResult && (
                <Alert
                  tone={adminTestResult.status === "SENT" ? "success" : "warning"}
                  title={
                    adminTestResult.status === "SENT"
                      ? `Entregue via ${notificationProviderLabel(adminTestResult.providerUsed)}${adminTestResult.failoverUsed ? " (com failover automático)" : ""}`
                      : `Envio adiado (${statusInfo("notification", adminTestResult.status).label})`
                  }
                >
                  {adminTestResult.status === "SENT"
                    ? `Email entregue com sucesso para ${adminTestEmail}.`
                    : `Diagnóstico: ${adminTestResult.errorCode ?? "NO_EMAIL_PROVIDER_CONFIGURED"}. Configure NA_PISTA_BREVO_API_KEY e/ou NA_PISTA_SMTP_* na Vercel.`}
                </Alert>
              )}
            </form>
          </Section>

          <Section
            title="Outbox global e fila de reenvio"
            description="Últimas 40 notificações da plataforma e dos comerciantes. Mensagens com falha ou em dead-letter podem ser reenviadas manualmente."
          >
            {notificationsOverview.error ? (
              <ErrorNotice error={notificationsOverview.error} />
            ) : (
              <DataTable
                rows={notifData?.recentMessages ?? null}
                rowKey={(m) => m.id}
                empty={{ title: "Nenhuma notificação registada na plataforma ainda." }}
                columns={[
                  {
                    key: "date",
                    header: "Data",
                    cell: (m) => <span className="mono subtle">{formatDate(m.sentAt ?? m.createdAt)}</span>,
                  },
                  {
                    key: "scope",
                    header: "Camada",
                    cell: (m) => (
                      <Badge tone={m.scope === "PLATFORM" ? "gold" : "neutral"}>
                        {m.scope === "PLATFORM" ? "Plataforma" : "Comerciante"}
                      </Badge>
                    ),
                  },
                  {
                    key: "event",
                    header: "Evento",
                    wrap: true,
                    cell: (m) => (
                      <div className="stack-sm" style={{ gap: 2 }}>
                        <strong>{notificationEventLabel(m.eventType)}</strong>
                        <span className="subtle" style={{ fontSize: 12 }}>
                          {m.recipientEmail}
                        </span>
                      </div>
                    ),
                  },
                  {
                    key: "provider",
                    header: "Fornecedor",
                    cell: (m) => (
                      <div className="row" style={{ gap: 6 }}>
                        <span>{notificationProviderLabel(m.providerUsed)}</span>
                        {m.failoverUsed && <Badge tone="gold">Failover</Badge>}
                      </div>
                    ),
                  },
                  {
                    key: "status",
                    header: "Estado",
                    cell: (m) => {
                      const info = statusInfo("notification", m.status);
                      return (
                        <div className="stack-sm" style={{ gap: 2 }}>
                          <Badge tone={info.tone}>
                            {info.label} ({m.attempts}/{m.maxAttempts})
                          </Badge>
                          {m.lastErrorCode && m.status !== "SENT" && (
                            <span className="subtle mono" style={{ fontSize: 11 }}>
                              {m.lastErrorCode}
                            </span>
                          )}
                        </div>
                      );
                    },
                  },
                  {
                    key: "actions",
                    header: "Acções",
                    srHeader: true,
                    cell: (m) =>
                      m.status !== "SENT" && m.status !== "SKIPPED" ? (
                        <Button
                          size="sm"
                          loading={retryingMessageId === m.id}
                          onClick={() => void handleRetryNotification(m.id)}
                        >
                          Reenviar agora
                        </Button>
                      ) : (
                        <span className="subtle">—</span>
                      ),
                  },
                ]}
              />
            )}
          </Section>
        </>
      )}

      {activatingOwnGpo !== null && (
        <ActivateOwnGpoModal
          integration={activatingOwnGpo}
          onClose={() => setActivatingOwnGpo(null)}
          onSaved={async () => {
            setActivatingOwnGpo(null);
            await Promise.all([ownGpoIntegrations.reload(), paymentsOverview.reload()]);
            toast.success("Terminal EMIS GPO Próprio configurado e activado (0% comissão)!");
          }}
        />
      )}

      {expiringOwnGpo !== null && (
        <ExpireOwnGpoModal
          integration={expiringOwnGpo}
          onClose={() => setExpiringOwnGpo(null)}
          onSaved={async () => {
            setExpiringOwnGpo(null);
            await ownGpoIntegrations.reload();
            toast.success("Pedido encerrado sem reembolso conforme termos de SLA de 15 dias.");
          }}
        />
      )}

      {editingGpoPlan !== null && (
        <GpoPlanEditorModal
          plan={editingGpoPlan}
          onClose={() => setEditingGpoPlan(null)}
          onSaved={async (saved) => {
            setEditingGpoPlan(null);
            await Promise.all([gpoPlans.reload(), paymentsOverview.reload()]);
            toast.success(`Escalão ${saved.name} actualizado.`);
          }}
        />
      )}

      {editingPlan !== null && (
        <PlanEditorModal
          plan={editingPlan === "new" ? null : editingPlan}
          definitions={definitions.data ?? []}
          onClose={() => setEditingPlan(null)}
          onSaved={async (saved) => {
            setEditingPlan(null);
            await plans.reload();
            toast.success(editingPlan === "new" ? `Pacote ${saved.name} criado.` : `Pacote ${saved.name} actualizado.`);
          }}
        />
      )}

      {managingOrg !== null && (
        <ManageSubscriptionModal
          organization={managingOrg}
          plans={planList}
          onClose={() => setManagingOrg(null)}
          onUpdated={async () => {
            setManagingOrg(null);
            await organizations.reload();
            toast.success(`Subscrição de ${managingOrg.name} actualizada.`);
          }}
        />
      )}

      <ConfirmDialog
        open={statusTarget !== null}
        onClose={() => {
          setStatusTarget(null);
          setStatusReason("");
        }}
        title={statusTarget?.nextStatus === "SUSPENDED" ? "Suspender organização?" : "Reactivar organização?"}
        description={
          statusTarget?.nextStatus === "SUSPENDED"
            ? `${statusTarget.org.name} perderá imediatamente o acesso operacional até ser reactivada.`
            : `${statusTarget?.org.name} recupera o acesso de acordo com a sua subscrição actual.`
        }
        confirmLabel={statusTarget?.nextStatus === "SUSPENDED" ? "Suspender" : "Reactivar"}
        destructive={statusTarget?.nextStatus === "SUSPENDED"}
        onConfirm={async () => {
          if (!statusTarget) return;
          await updateAdminOrganizationStatus(statusTarget.org.id, {
            status: statusTarget.nextStatus,
            ...(statusReason.trim() ? { reason: statusReason.trim() } : {}),
          });
          await organizations.reload();
          toast.success(statusTarget.nextStatus === "SUSPENDED" ? "Organização suspensa." : "Organização reactivada.");
        }}
      >
        <Field label="Motivo para auditoria (opcional)">
          <input id="org-status-reason" className="input" maxLength={500} value={statusReason} onChange={(e) => setStatusReason(e.target.value)} placeholder="Ex.: Regularização operacional" />
        </Field>
      </ConfirmDialog>
    </main>
  );
}

function PlanEditorModal({
  plan,
  definitions,
  onClose,
  onSaved,
}: {
  plan: Plan | null;
  definitions: AdminEntitlementDefinition[];
  onClose: () => void;
  onSaved: (plan: Plan) => Promise<void>;
}) {
  const isNew = plan === null;
  const boolDefs = definitions.filter((d) => d.valueType === "BOOLEAN");
  const limitDefs = definitions.filter((d) => d.valueType === "LIMIT");

  const [key, setKey] = useState(plan?.key ?? "");
  const [name, setName] = useState(plan?.name ?? "");
  const [description, setDescription] = useState(plan?.description ?? "");
  const [status, setStatus] = useState<"ACTIVE" | "ARCHIVED">(plan?.status ?? "ACTIVE");
  const [isPublic, setIsPublic] = useState<boolean>(plan?.isPublic ?? true);
  const [currency, setCurrency] = useState(plan?.currency ?? "");
  const [priceMajor, setPriceMajor] = useState(plan?.priceMinor != null ? (plan.priceMinor / 100).toFixed(2) : "");
  const [billingPeriodDays, setBillingPeriodDays] = useState(plan?.billingPeriodDays != null ? String(plan.billingPeriodDays) : "30");
  const [trialDays, setTrialDays] = useState(String(plan?.trialDays ?? 0));

  const [enabledModules, setEnabledModules] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const d of boolDefs) {
      const existing = plan?.entitlements.find((e) => e.key === d.key);
      initial[d.key] = existing ? existing.value === true : d.key === "catalog.enabled";
    }
    return initial;
  });

  const [limitValues, setLimitValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const d of limitDefs) {
      const existing = plan?.entitlements.find((e) => e.key === d.key);
      initial[d.key] = existing && typeof existing.value === "number" ? String(existing.value) : "";
    }
    return initial;
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  function toggleModule(modKey: string, checked: boolean) {
    setEnabledModules((prev) => {
      const next = { ...prev, [modKey]: checked };
      if (checked) {
        const def = boolDefs.find((d) => d.key === modKey);
        for (const req of def?.requires ?? []) {
          next[req] = true;
        }
      } else {
        for (const def of boolDefs) {
          if (def.requires.includes(modKey)) {
            next[def.key] = false;
          }
        }
      }
      return next;
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const entitlements: PlanEntitlement[] = [];
      for (const d of boolDefs) {
        entitlements.push({ key: d.key, valueType: "BOOLEAN", value: Boolean(enabledModules[d.key]) });
      }
      for (const d of limitDefs) {
        const raw = (limitValues[d.key] ?? "").trim();
        if (raw !== "") {
          const parsed = Number.parseInt(raw, 10);
          if (!Number.isFinite(parsed) || parsed < 0) {
            throw new Error(`O limite ${entitlementLabel(d.key)} deve ser um número inteiro não negativo.`);
          }
          entitlements.push({ key: d.key, valueType: "LIMIT", value: parsed });
        }
      }

      const trimmedCurrency = currency.trim().toUpperCase();
      const parsedPriceMinor = priceMajor.trim() !== "" ? Math.round(Number(priceMajor.replace(",", ".")) * 100) : null;
      const parsedBillingDays = billingPeriodDays.trim() !== "" ? Number.parseInt(billingPeriodDays.trim(), 10) : null;
      const parsedTrialDays = Number.parseInt(trialDays.trim() || "0", 10);

      if (isNew) {
        const saved = await createAdminPlan({
          key: key.trim().toUpperCase(),
          name: name.trim(),
          description: description.trim() || null,
          isPublic,
          currency: trimmedCurrency || null,
          priceMinor: parsedPriceMinor,
          billingPeriodDays: parsedBillingDays,
          trialDays: parsedTrialDays,
          entitlements,
        });
        await onSaved(saved);
      } else {
        const saved = await updateAdminPlan(plan.id, {
          name: name.trim(),
          description: description.trim() || null,
          status,
          isPublic,
          currency: trimmedCurrency || null,
          priceMinor: parsedPriceMinor,
          billingPeriodDays: parsedBillingDays,
          trialDays: parsedTrialDays,
          entitlements,
        });
        await onSaved(saved);
      }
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
      title={isNew ? "Novo pacote" : `Editar pacote: ${plan.name}`}
      description="Configura visibilidade, período experimental, módulos activos e limites deste pacote."
    >
      <form onSubmit={submit}>
        <div className="grid-2">
          {isNew ? (
            <Field label="Chave única (KEY)" hint="2–64 letras maiúsculas, dígitos ou underscore. Ex.: CATALOGO_PRO">
              <input
                id="plan-key"
                className="input mono"
                required
                pattern="[A-Z0-9_]{2,64}"
                value={key}
                onChange={(e) => setKey(e.target.value.toUpperCase())}
                placeholder="CATALOGO_BASE"
              />
            </Field>
          ) : (
            <Field label="Chave única (KEY)">
              <input id="plan-key" className="input mono" value={plan.key} disabled />
            </Field>
          )}
          <Field label="Nome comercial">
            <input id="plan-name" className="input" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Pacote Catálogo" />
          </Field>
        </div>

        <Field label="Descrição (opcional)">
          <input id="plan-description" className="input" maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Resumo para o comerciante na escolha de planos" />
        </Field>

        <div className="grid-3">
          <Field label="Moeda (opcional)" hint="ISO-4217 (ex.: AOA)">
            <input id="plan-currency" className="input mono" maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} placeholder="AOA" />
          </Field>
          <Field label="Preço (opcional)" hint="Vazio = sob consulta">
            <input id="plan-price" className="input" type="number" step="0.01" min="0" value={priceMajor} onChange={(e) => setPriceMajor(e.target.value)} placeholder="0.00" />
          </Field>
          <Field label="Período (dias)">
            <input id="plan-period" className="input" type="number" min="1" max="3660" value={billingPeriodDays} onChange={(e) => setBillingPeriodDays(e.target.value)} />
          </Field>
        </div>

        <div className="grid-2">
          <Field label="Período experimental (dias)" hint="0 = entra como Pendente; >0 = inicia em Trial imediato">
            <input id="plan-trial" className="input" type="number" min="0" max="365" required value={trialDays} onChange={(e) => setTrialDays(e.target.value)} />
          </Field>
          {!isNew ? (
            <Field label="Estado">
              <select id="plan-status" className="select" value={status} onChange={(e) => setStatus(e.target.value as "ACTIVE" | "ARCHIVED")}>
                <option value="ACTIVE">Activo</option>
                <option value="ARCHIVED">Arquivado</option>
              </select>
            </Field>
          ) : (
            <div />
          )}
        </div>

        <label className="checkbox-row" style={{ marginBottom: "var(--np-space-4)" }}>
          <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
          <span>Pacote público (visível para novos comerciantes durante o onboarding)</span>
        </label>

        <fieldset style={{ border: "1px solid var(--np-border)", borderRadius: "var(--np-radius)", padding: "var(--np-space-3)", margin: "0 0 var(--np-space-4)" }}>
          <legend style={{ padding: "0 6px", fontWeight: 600, fontSize: 13 }}>Módulos incluídos</legend>
          <div className="stack-sm">
            {boolDefs.map((def) => (
              <label key={def.key} className="checkbox-row">
                <input type="checkbox" checked={Boolean(enabledModules[def.key])} onChange={(e) => toggleModule(def.key, e.target.checked)} />
                <span>
                  <strong>{entitlementLabel(def.key)}</strong> <code className="mono subtle">{def.key}</code>
                  {def.requires.length > 0 && (
                    <span className="subtle" style={{ fontSize: 12 }}>
                      {" "}
                      (requer {def.requires.map(entitlementShortLabel).join(", ")})
                    </span>
                  )}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {limitDefs.length > 0 && (
          <fieldset style={{ border: "1px solid var(--np-border)", borderRadius: "var(--np-radius)", padding: "var(--np-space-3)", margin: "0 0 var(--np-space-4)" }}>
            <legend style={{ padding: "0 6px", fontWeight: 600, fontSize: 13 }}>Limites numéricos (deixar vazio = sem limite)</legend>
            <div className="grid-3">
              {limitDefs.map((def) => (
                <Field key={def.key} label={entitlementShortLabel(def.key)}>
                  <input
                    id={`limit-${def.key}`}
                    className="input"
                    type="number"
                    min="0"
                    value={limitValues[def.key] ?? ""}
                    onChange={(e) => setLimitValues((prev) => ({ ...prev, [def.key]: e.target.value }))}
                    placeholder="ilimitado"
                  />
                </Field>
              ))}
            </div>
          </fieldset>
        )}

        {!isNew && (
          <Alert tone="info">
            Alterar módulos ou limites deste pacote não modifica retroactivamente o snapshot congelado de subscrições já activas. Para aplicar novas regras a uma empresa existente,
            actualiza a subscrição da organização no separador Organizações.
          </Alert>
        )}

        {error ? <ErrorNotice error={error} /> : null}
        <div className="modal-footer">
          <Button onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={busy} disabled={name.trim().length === 0 || (isNew && key.trim().length < 2)}>
            {isNew ? "Criar pacote" : "Guardar alterações"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ManageSubscriptionModal({
  organization,
  plans,
  onClose,
  onUpdated,
}: {
  organization: AdminOrganizationSummary;
  plans: Plan[];
  onClose: () => void;
  onUpdated: () => Promise<void>;
}) {
  const activePlans = plans.filter((p) => p.status === "ACTIVE");
  const selectablePlans = activePlans.length > 0 ? activePlans : plans;

  const [planKey, setPlanKey] = useState(organization.subscription?.planKey ?? selectablePlans[0]?.key ?? "");
  const [toStatus, setToStatus] = useState<SubscriptionStatus>(
    organization.subscription?.status === "PENDING" || !organization.subscription ? "ACTIVE" : organization.subscription.status,
  );
  const [periodDays, setPeriodDays] = useState("30");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const parsedDays = periodDays.trim() !== "" ? Number.parseInt(periodDays.trim(), 10) : undefined;
      await transitionAdminSubscription(organization.id, {
        toStatus,
        ...(planKey ? { planKey } : {}),
        ...(parsedDays && Number.isFinite(parsedDays) ? { periodDays: parsedDays } : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      await onUpdated();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Subscrição: ${organization.name}`}
      description="Transição auditada de estado e pacote. Activa subscrições pendentes ou altera o conjunto de módulos contratados."
    >
      <form onSubmit={submit}>
        <Field label="Pacote / Plano">
          <select id="admin-sub-plan" className="select" value={planKey} onChange={(e) => setPlanKey(e.target.value)} required>
            {selectablePlans.length === 0 && <option value="">Nenhum pacote disponível</option>}
            {selectablePlans.map((p) => (
              <option key={p.key} value={p.key}>
                {p.name} ({p.key})
              </option>
            ))}
          </select>
        </Field>

        <div className="grid-2">
          <Field label="Estado alvo">
            <select id="admin-sub-status" className="select" value={toStatus} onChange={(e) => setToStatus(e.target.value as SubscriptionStatus)}>
              {SUBSCRIPTION_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {statusInfo("subscription", st).label} ({st})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Validade (dias)" hint="Aplicado em Activa ou Experimental">
            <input id="admin-sub-days" className="input" type="number" min="1" max="3660" value={periodDays} onChange={(e) => setPeriodDays(e.target.value)} />
          </Field>
        </div>

        <Field label="Motivo para auditoria (opcional)">
          <input
            id="admin-sub-reason"
            className="input"
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ex.: Activação validada para testes comerciais"
          />
        </Field>

        {error ? <ErrorNotice error={error} /> : null}
        <div className="modal-footer">
          <Button onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!planKey}>
            Aplicar transição
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function GpoPlanEditorModal({
  plan,
  onClose,
  onSaved,
}: {
  plan: GpoAddonPlan;
  onClose: () => void;
  onSaved: (plan: GpoAddonPlan) => Promise<void>;
}) {
  const [name, setName] = useState(plan.name);
  const [description, setDescription] = useState(plan.description ?? "");
  const [monthlyMajor, setMonthlyMajor] = useState((plan.monthlyPriceMinor / 100).toFixed(2));
  const [commissionPercent, setCommissionPercent] = useState(String(plan.commissionPercent));
  const [billingPeriodDays, setBillingPeriodDays] = useState(plan.billingPeriodDays != null ? String(plan.billingPeriodDays) : "");
  const [status, setStatus] = useState<"ACTIVE" | "ARCHIVED">(plan.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const priceMinor = Math.round(Number(monthlyMajor.replace(",", ".")) * 100);
      const commissionRateBps = Math.round(Number(commissionPercent.replace(",", ".")) * 100);
      const parsedDays = billingPeriodDays.trim() !== "" ? Number.parseInt(billingPeriodDays.trim(), 10) : null;
      if (!Number.isFinite(priceMinor) || priceMinor < 0) {
        throw new Error("A mensalidade deve ser um valor válido (0 ou superior).");
      }
      if (!Number.isFinite(commissionRateBps) || commissionRateBps < 0 || commissionRateBps > 10000) {
        throw new Error("A taxa de comissão deve estar entre 0% e 100%.");
      }
      const saved = await updateAdminGpoPlan(plan.id, {
        name: name.trim(),
        description: description.trim() || null,
        monthlyPriceMinor: priceMinor,
        commissionRateBps,
        billingPeriodDays: parsedDays,
        status,
      });
      await onSaved(saved);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Editar escalão GPO: ${plan.name}`}
      description="Altera mensalidade, taxa percentual por venda paga ou estado deste escalão EMIS GPO. Subscrições já activas preservam o snapshot contratado até renovação."
    >
      <form onSubmit={submit}>
        <div className="grid-2">
          <Field label="Chave (KEY)">
            <input id="gpo-key" className="input mono" value={plan.key} disabled />
          </Field>
          <Field label="Nome comercial">
            <input id="gpo-name" className="input" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        </div>

        <Field label="Descrição">
          <input id="gpo-description" className="input" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>

        <div className="grid-3">
          <Field label="Mensalidade (AOA)" hint="0.00 = gratuito">
            <input id="gpo-price" className="input" type="number" step="0.01" min="0" required value={monthlyMajor} onChange={(e) => setMonthlyMajor(e.target.value)} />
          </Field>
          <Field label="Taxa por venda (%)" hint="Ex.: 20, 15, 10 ou 5">
            <input id="gpo-commission" className="input" type="number" step="0.01" min="0" max="100" required value={commissionPercent} onChange={(e) => setCommissionPercent(e.target.value)} />
          </Field>
          <Field label="Período (dias)" hint="Vazio = sem expiração">
            <input id="gpo-period" className="input" type="number" min="1" max="365" value={billingPeriodDays} onChange={(e) => setBillingPeriodDays(e.target.value)} />
          </Field>
        </div>

        <Field label="Estado">
          <select id="gpo-status" className="select" value={status} onChange={(e) => setStatus(e.target.value as "ACTIVE" | "ARCHIVED")}>
            <option value="ACTIVE">Activo</option>
            <option value="ARCHIVED">Arquivado</option>
          </select>
        </Field>

        {error ? <ErrorNotice error={error} /> : null}
        <div className="modal-footer">
          <Button onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={busy} disabled={name.trim().length < 2}>
            Guardar alterações
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ActivateOwnGpoModal({
  integration,
  onClose,
  onSaved,
}: {
  integration: OwnGpoIntegration;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [frameToken, setFrameToken] = useState("");
  const [callbackSecret, setCallbackSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await activateAdminOwnGpoIntegration(integration.id, {
        frameToken: frameToken.trim(),
        callbackSecret: callbackSecret.trim(),
      });
      await onSaved();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Activar GPO Próprio: ${integration.organizationName ?? integration.organizationId}`}
      description="As credenciais EMIS são encriptadas em repouso (AES-256-GCM vinculadas a esta organização) e nunca voltam a ser exibidas em texto simples."
    >
      <form onSubmit={submit} className="stack">
        <Alert tone="info" title="URL de Callback EMIS dedicado desta organização">
          Configure no portal EMIS desta empresa o endpoint S2S:{" "}
          <code className="mono">{integration.callbackEndpointPath}?k=&lt;CALLBACK_SECRET&gt;</code>
        </Alert>
        <Field label="EMIS Frame Token *" hint="Emitido pela EMIS em nome desta empresa">
          <input
            id="own-gpo-frame-token"
            type="password"
            className="input mono"
            required
            minLength={8}
            value={frameToken}
            onChange={(e) => setFrameToken(e.target.value)}
            placeholder="Frame token EMIS"
          />
        </Field>
        <Field label="Segredo de Callback S2S *" hint="Mínimo 16 caracteres (mesmo segredo usado em ?k=...)">
          <input
            id="own-gpo-callback-secret"
            type="password"
            className="input mono"
            required
            minLength={16}
            value={callbackSecret}
            onChange={(e) => setCallbackSecret(e.target.value)}
            placeholder="Segredo forte de callback (mín. 16 chars)"
          />
        </Field>
        {error ? <ErrorNotice error={error} /> : null}
        <div className="modal-footer">
          <Button onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={busy} disabled={frameToken.trim().length < 8 || callbackSecret.trim().length < 16}>
            Encriptar e activar GPO Próprio
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ExpireOwnGpoModal({
  integration,
  onClose,
  onSaved,
}: {
  integration: OwnGpoIntegration;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await expireAdminOwnGpoIntegration(integration.id, reason.trim());
      await onSaved();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Encerrar integração sem reembolso"
      description={`Encerra o pedido de ${integration.organizationName ?? integration.organizationId} como EXPIRED_NO_REFUND. O comerciante precisará de contratar e pagar novamente (100.000 Kz).`}
    >
      <form onSubmit={submit} className="stack">
        <Field label="Motivo documentado para auditoria *">
          <input
            id="own-gpo-expire-reason"
            className="input"
            required
            minLength={5}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ex.: Prazo de 15 dias excedido sem entrega da autorização/token da EMIS pela empresa contratante."
          />
        </Field>
        {error ? <ErrorNotice error={error} /> : null}
        <div className="modal-footer">
          <Button onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" variant="danger" loading={busy} disabled={reason.trim().length < 5}>
            Confirmar encerramento s/ reembolso
          </Button>
        </div>
      </form>
    </Modal>
  );
}
