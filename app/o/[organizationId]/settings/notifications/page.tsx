"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHeader, Section } from "../../../../../components/patterns/Page";
import { Button } from "../../../../../components/ui/Button";
import { Badge, DataTable, Stat } from "../../../../../components/ui/Data";
import { Alert, ErrorNotice, PermissionDenied, Skeleton } from "../../../../../components/ui/Feedback";
import { Field } from "../../../../../components/ui/Form";
import { useToast } from "../../../../../components/ui/Toast";
import {
  getOrganizationNotificationSettings,
  listOrganizationNotifications,
  MERCHANT_TOGGLE_CATALOG,
  notificationEventLabel,
  notificationProviderLabel,
  testOrganizationNotificationTransport,
  updateOrganizationNotificationSettings,
  type DispatchOutcome,
  type MerchantToggleEventKey,
  type NotificationTransportMode,
  type OrganizationNotificationSettings,
} from "../../../../../lib/api/notifications";
import { roleCan } from "../../../../../lib/permissions";
import { useSession } from "../../../../../lib/session/SessionContext";
import { statusInfo } from "../../../../../lib/status";
import { useAsync } from "../../../../../lib/useAsync";

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("pt-PT", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace("T", " ");
  }
}

function parseEmailList(raw: string): string[] {
  return raw
    .split(/[,\n;]+/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export default function OrganizationNotificationsPage() {
  const params = useParams<{ organizationId: string }>();
  const organizationId = params.organizationId;
  const { identity } = useSession();
  const toast = useToast();

  const roleKey = identity?.memberships.find((m) => m.organizationId === organizationId)?.roleKey;
  const canRead = roleCan(roleKey, "notifications.read");
  const canManage = roleCan(roleKey, "notifications.manage");

  const settingsReq = useAsync(() => getOrganizationNotificationSettings(organizationId), [organizationId], {
    enabled: canRead,
  });
  const messagesReq = useAsync(() => listOrganizationNotifications(organizationId, { limit: 40 }), [organizationId], {
    enabled: canRead,
  });

  const [transportMode, setTransportMode] = useState<NotificationTransportMode>("PLATFORM_DEFAULT");
  const [fromName, setFromName] = useState("");
  const [fromEmail, setFromEmail] = useState("");
  const [replyToEmail, setReplyToEmail] = useState("");
  const [alertRecipientsRaw, setAlertRecipientsRaw] = useState("");
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPass, setSmtpPass] = useState("");
  const [fallbackToPlatform, setFallbackToPlatform] = useState(true);
  const [enabledEvents, setEnabledEvents] = useState<Record<MerchantToggleEventKey, boolean>>({
    order_paid_merchant: true,
    order_paid_customer: true,
    order_submitted_merchant: true,
    order_submitted_customer: true,
    order_confirmed_customer: true,
    order_completed_customer: true,
    order_canceled_customer: true,
    order_payment_failed_customer: true,
    appointment_lifecycle_customer: true,
    inventory_zero_stock_merchant: true,
  });

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);

  const [testEmail, setTestEmail] = useState("");
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState<unknown>(null);
  const [testOutcome, setTestOutcome] = useState<DispatchOutcome | null>(null);

  useEffect(() => {
    if (identity?.email && !testEmail) {
      setTestEmail(identity.email);
    }
  }, [identity?.email, testEmail]);

  function hydrateForm(data: OrganizationNotificationSettings) {
    setTransportMode(data.transportMode);
    setFromName(data.fromName ?? "");
    setFromEmail(data.fromEmail ?? "");
    setReplyToEmail(data.replyToEmail ?? "");
    setAlertRecipientsRaw(data.alertRecipients.join(", "));
    setSmtpHost(data.smtpHost ?? "");
    setSmtpPort(String(data.smtpPort ?? 587));
    setSmtpSecure(Boolean(data.smtpSecure));
    setSmtpUser(data.smtpUser ?? "");
    setSmtpPass("");
    setFallbackToPlatform(data.fallbackToPlatform);
    setEnabledEvents({ ...data.enabledEvents });
  }

  useEffect(() => {
    if (settingsReq.data) {
      hydrateForm(settingsReq.data);
    }
  }, [settingsReq.data]);

  if (!canRead) {
    return (
      <div>
        <PageHeader
          title="Notificações"
          description="Alertas comerciais por email para a sua equipa e clientes finais."
          breadcrumbs={[{ label: "Definições" }, { label: "Notificações" }]}
        />
        <PermissionDenied action="Apenas Proprietários, Administradores ou Gestores podem consultar as notificações." />
      </div>
    );
  }

  const settings = settingsReq.data;
  const customSmtpEntitled = Boolean(settings?.customSmtpEntitled);
  const usingCustomSmtp = transportMode === "MERCHANT_SMTP" && customSmtpEntitled;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    setSaveError(null);
    try {
      const parsedPort = Number.parseInt(smtpPort.trim() || "587", 10);
      const updated = await updateOrganizationNotificationSettings(organizationId, {
        transportMode: customSmtpEntitled ? transportMode : "PLATFORM_DEFAULT",
        fromName: fromName.trim() || null,
        fromEmail: fromEmail.trim() || null,
        replyToEmail: replyToEmail.trim() || null,
        alertRecipients: parseEmailList(alertRecipientsRaw),
        ...(customSmtpEntitled
          ? {
              smtpHost: smtpHost.trim() || null,
              smtpPort: Number.isFinite(parsedPort) ? parsedPort : 587,
              smtpSecure,
              smtpUser: smtpUser.trim() || null,
              ...(smtpPass.trim() ? { smtpPass: smtpPass.trim() } : {}),
              fallbackToPlatform,
            }
          : {}),
        enabledEvents,
      });
      settingsReq.setData(updated);
      hydrateForm(updated);
      toast.success("Configurações de notificações guardadas.");
    } catch (err) {
      setSaveError(err);
    } finally {
      setSaving(false);
    }
  }

  async function handleSendTest(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !testEmail.trim()) return;
    setTesting(true);
    setTestError(null);
    setTestOutcome(null);
    try {
      const outcome = await testOrganizationNotificationTransport(organizationId, testEmail.trim());
      setTestOutcome(outcome);
      await Promise.all([settingsReq.reload(), messagesReq.reload()]);
      if (outcome.status === "SENT") {
        toast.success(`Email de teste enviado via ${notificationProviderLabel(outcome.providerUsed)}.`);
      } else {
        toast.info("Email de teste registado na fila de reenvio — consulte o diagnóstico abaixo.");
      }
    } catch (err) {
      setTestError(err);
      await settingsReq.reload();
    } finally {
      setTesting(false);
    }
  }

  function toggleEvent(key: MerchantToggleEventKey, checked: boolean) {
    setEnabledEvents((prev) => ({ ...prev, [key]: checked }));
  }

  const orderEvents = MERCHANT_TOGGLE_CATALOG.filter((e) => e.group === "orders");
  const serviceEvents = MERCHANT_TOGGLE_CATALOG.filter((e) => e.group === "services");
  const inventoryEvents = MERCHANT_TOGGLE_CATALOG.filter((e) => e.group === "inventory");

  return (
    <div>
      <PageHeader
        title="Notificações"
        description="Configure os emails comerciais enviados aos seus clientes e alertas internos da sua loja. Os alertas oficiais de subscrição e cobrança da plataforma são sempre entregues pelo Na Pista."
        breadcrumbs={[{ label: "Definições" }, { label: "Notificações" }]}
      />

      {settingsReq.error ? (
        <ErrorNotice error={settingsReq.error} onRetry={() => void settingsReq.reload()} />
      ) : !settings ? (
        <div role="status" aria-live="polite" className="stack">
          <span className="sr-only">A carregar configurações de notificações…</span>
          <Skeleton height={120} />
          <Skeleton height={220} />
        </div>
      ) : (
        <>
          <div className="grid-3" style={{ marginBottom: "var(--np-space-6)" }}>
            <Stat
              label="Modo de envio activo"
              value={
                <Badge tone={settings.transportMode === "MERCHANT_SMTP" ? "gold" : "success"}>
                  {settings.transportMode === "MERCHANT_SMTP" ? "SMTP Próprio" : "Padrão Na Pista"}
                </Badge>
              }
              hint={
                settings.transportMode === "MERCHANT_SMTP"
                  ? settings.smtpHost ?? "Servidor personalizado"
                  : "Brevo API com cobertura automática SMTP"
              }
            />
            <Stat
              label="Consumo partilhado hoje"
              value={`${settings.sharedUsedToday} / ${settings.sharedDailyLimit}`}
              hint="Envios comerciais normais no transporte padrão (recibos críticos não são bloqueados)"
            />
            <Stat
              label="SMTP Próprio (Enterprise)"
              value={
                <Badge tone={customSmtpEntitled ? "success" : "neutral"}>
                  {customSmtpEntitled ? "Disponível no seu plano" : "Exclusivo Enterprise"}
                </Badge>
              }
              hint={
                settings.lastVerifiedAt
                  ? `Última verificação: ${formatDateTime(settings.lastVerifiedAt)}`
                  : customSmtpEntitled
                    ? "Envie com o domínio e servidor da sua empresa"
                    : "Faça upgrade para usar o seu próprio servidor SMTP"
              }
            />
          </div>

          {settings.lastError && (
            <div style={{ marginBottom: "var(--np-space-5)" }}>
              <Alert tone="warning" title="Último aviso do servidor SMTP próprio">
                {settings.lastError}
              </Alert>
            </div>
          )}

          <form onSubmit={handleSave} className="stack">
            <Section
              title="Transporte de Email Comercial"
              description="Escolha entre o motor pronto-a-usar da plataforma Na Pista ou o servidor SMTP dedicado da sua empresa."
            >
              <div className="card stack">
                <div className="grid-2">
                  <label
                    className="card"
                    style={{
                      cursor: canManage ? "pointer" : "default",
                      borderColor: transportMode === "PLATFORM_DEFAULT" ? "var(--np-accent)" : "var(--np-border)",
                      margin: 0,
                    }}
                  >
                    <div className="row" style={{ alignItems: "flex-start", gap: 10 }}>
                      <input
                        type="radio"
                        name="transportMode"
                        value="PLATFORM_DEFAULT"
                        checked={transportMode === "PLATFORM_DEFAULT"}
                        onChange={() => setTransportMode("PLATFORM_DEFAULT")}
                        disabled={!canManage}
                        style={{ marginTop: 4 }}
                      />
                      <div className="stack-sm" style={{ gap: 4 }}>
                        <div className="row">
                          <strong>Padrão da Plataforma Na Pista</strong>
                          <Badge tone="success">Incluído</Badge>
                        </div>
                        <span className="muted" style={{ fontSize: 13 }}>
                          Pronto a funcionar sem configuração técnica. Usa Brevo como primário com comutação automática
                          para SMTP em caso de limite ou falha.
                        </span>
                      </div>
                    </div>
                  </label>

                  <label
                    className="card"
                    style={{
                      cursor: canManage && customSmtpEntitled ? "pointer" : "not-allowed",
                      opacity: customSmtpEntitled ? 1 : 0.82,
                      borderColor: transportMode === "MERCHANT_SMTP" ? "var(--np-accent)" : "var(--np-border)",
                      margin: 0,
                    }}
                  >
                    <div className="row" style={{ alignItems: "flex-start", gap: 10 }}>
                      <input
                        type="radio"
                        name="transportMode"
                        value="MERCHANT_SMTP"
                        checked={transportMode === "MERCHANT_SMTP"}
                        onChange={() => setTransportMode("MERCHANT_SMTP")}
                        disabled={!canManage || !customSmtpEntitled}
                        style={{ marginTop: 4 }}
                      />
                      <div className="stack-sm" style={{ gap: 4 }}>
                        <div className="row">
                          <strong>Servidor SMTP Próprio</strong>
                          <Badge tone="gold">Enterprise</Badge>
                        </div>
                        <span className="muted" style={{ fontSize: 13 }}>
                          Envie emails comerciais directamente pelo domínio da sua empresa (ex.: encomendas@sualoja.ao)
                          com credenciais encriptadas em repouso.
                        </span>
                      </div>
                    </div>
                  </label>
                </div>

                {!customSmtpEntitled && (
                  <Alert tone="info" title="Servidor SMTP próprio é exclusivo do plano Enterprise">
                    A sua loja já envia notificações comerciais normalmente através do transporte padrão Na Pista. Para
                    ligar o seu próprio servidor SMTP e domínio de email,{" "}
                    <Link href={`/o/${organizationId}/settings/plan`} style={{ textDecoration: "underline" }}>
                      faça upgrade para o plano Enterprise
                    </Link>
                    .
                  </Alert>
                )}

                {usingCustomSmtp && (
                  <div
                    className="stack"
                    style={{
                      borderTop: "1px solid var(--np-border)",
                      paddingTop: "var(--np-space-4)",
                      marginTop: "var(--np-space-2)",
                    }}
                  >
                    <div className="grid-3">
                      <Field label="Servidor SMTP (Host) *" hint="Ex.: smtp.zoho.com ou mail.sualoja.ao">
                        <input
                          id="smtp-host"
                          className="input mono"
                          value={smtpHost}
                          onChange={(e) => setSmtpHost(e.target.value)}
                          placeholder="smtp.sualoja.ao"
                          disabled={!canManage}
                          required
                        />
                      </Field>
                      <Field label="Porta SMTP *" hint="587 (STARTTLS) ou 465 (SSL/TLS)">
                        <input
                          id="smtp-port"
                          type="number"
                          min={1}
                          max={65535}
                          className="input mono"
                          value={smtpPort}
                          onChange={(e) => setSmtpPort(e.target.value)}
                          disabled={!canManage}
                          required
                        />
                      </Field>
                      <Field label="Email remetente (From) *" hint="Autorizado no seu servidor SMTP">
                        <input
                          id="smtp-from-email"
                          type="email"
                          className="input"
                          value={fromEmail}
                          onChange={(e) => setFromEmail(e.target.value)}
                          placeholder="encomendas@sualoja.ao"
                          disabled={!canManage}
                        />
                      </Field>
                    </div>

                    <div className="grid-2">
                      <Field label="Utilizador SMTP *">
                        <input
                          id="smtp-user"
                          className="input mono"
                          value={smtpUser}
                          onChange={(e) => setSmtpUser(e.target.value)}
                          placeholder="encomendas@sualoja.ao"
                          disabled={!canManage}
                          required
                        />
                      </Field>
                      <Field
                        label={settings.smtpPasswordConfigured ? "Palavra-passe SMTP (opcional)" : "Palavra-passe SMTP *"}
                        hint={
                          settings.smtpPasswordConfigured
                            ? "Palavra-passe encriptada guardada (AES-256-GCM). Deixe vazio para manter."
                            : "Guardada encriptada em repouso e vinculada apenas a esta organização."
                        }
                      >
                        <input
                          id="smtp-pass"
                          type="password"
                          className="input mono"
                          value={smtpPass}
                          onChange={(e) => setSmtpPass(e.target.value)}
                          placeholder={settings.smtpPasswordConfigured ? "•••••••••••• (mantida)" : "Senha ou App Password"}
                          disabled={!canManage}
                          required={!settings.smtpPasswordConfigured}
                        />
                      </Field>
                    </div>

                    <div className="stack-sm">
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={smtpSecure}
                          onChange={(e) => setSmtpSecure(e.target.checked)}
                          disabled={!canManage}
                        />
                        <span>Usar ligação TLS/SSL implícita (recomendado para porta 465; desmarque para porta 587)</span>
                      </label>
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={fallbackToPlatform}
                          onChange={(e) => setFallbackToPlatform(e.target.checked)}
                          disabled={!canManage}
                        />
                        <span>
                          Usar o transporte da plataforma Na Pista como cobertura automática se o meu servidor SMTP falhar
                        </span>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </Section>

            <Section
              title="Identidade e Destinatários de Alertas"
              description="Personalize o nome exibido aos seus clientes e os endereços internos que recebem avisos de vendas e stock."
            >
              <div className="card stack">
                <div className="grid-2">
                  <Field label="Nome do remetente (opcional)" hint="Por omissão usa o nome da sua Loja Online.">
                    <input
                      id="notif-from-name"
                      className="input"
                      maxLength={120}
                      value={fromName}
                      onChange={(e) => setFromName(e.target.value)}
                      placeholder="Ex.: Coky Licious"
                      disabled={!canManage}
                    />
                  </Field>
                  <Field
                    label="Email de resposta (Reply-To)"
                    hint="Quando um cliente responder ao email da encomenda, a resposta chega aqui."
                  >
                    <input
                      id="notif-reply-to"
                      type="email"
                      className="input"
                      value={replyToEmail}
                      onChange={(e) => setReplyToEmail(e.target.value)}
                      placeholder="apoio@sualoja.ao"
                      disabled={!canManage}
                    />
                  </Field>
                </div>

                <Field
                  label="Destinatários de alertas da loja (separados por vírgula)"
                  hint="Recebem avisos de vendas pagas, novas encomendas e stock a zero. Se ficar vazio, são notificados os Proprietários e Administradores activos."
                >
                  <input
                    id="notif-alert-recipients"
                    className="input"
                    value={alertRecipientsRaw}
                    onChange={(e) => setAlertRecipientsRaw(e.target.value)}
                    placeholder="gerencia@sualoja.ao, vendas@sualoja.ao"
                    disabled={!canManage}
                  />
                </Field>
              </div>
            </Section>

            <Section
              title="Eventos Comerciais Automáticos"
              description="Escolha que notificações automáticas a sua empresa envia à equipa e aos clientes finais."
            >
              <div className="card stack">
                <div>
                  <h3 style={{ fontSize: 14, margin: "0 0 8px" }}>Vendas, Pagamentos e Encomendas</h3>
                  <div className="stack-sm">
                    {orderEvents.map((ev) => (
                      <label key={ev.key} className="checkbox-row" style={{ alignItems: "flex-start" }}>
                        <input
                          type="checkbox"
                          checked={Boolean(enabledEvents[ev.key])}
                          onChange={(e) => toggleEvent(ev.key, e.target.checked)}
                          disabled={!canManage}
                          style={{ marginTop: 3 }}
                        />
                        <span>
                          <strong>{ev.label}</strong>
                          <span className="subtle" style={{ display: "block", fontSize: 12 }}>
                            {ev.description}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                <div style={{ borderTop: "1px solid var(--np-border)", paddingTop: "var(--np-space-3)" }}>
                  <h3 style={{ fontSize: 14, margin: "0 0 8px" }}>Serviços e Inventário</h3>
                  <div className="stack-sm">
                    {[...serviceEvents, ...inventoryEvents].map((ev) => (
                      <label key={ev.key} className="checkbox-row" style={{ alignItems: "flex-start" }}>
                        <input
                          type="checkbox"
                          checked={Boolean(enabledEvents[ev.key])}
                          onChange={(e) => toggleEvent(ev.key, e.target.checked)}
                          disabled={!canManage}
                          style={{ marginTop: 3 }}
                        />
                        <span>
                          <strong>{ev.label}</strong>
                          <span className="subtle" style={{ display: "block", fontSize: 12 }}>
                            {ev.description}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {saveError ? <ErrorNotice error={saveError} /> : null}

                {canManage && (
                  <div className="row">
                    <Button type="submit" variant="primary" loading={saving}>
                      Guardar configurações
                    </Button>
                  </div>
                )}
              </div>
            </Section>
          </form>

          {canManage && (
            <Section
              title="Testar envio de email"
              description="Valide a entrega real com o transporte actualmente guardado (verifica autenticação SMTP se o modo SMTP Próprio estiver activo)."
            >
              <form className="card stack" onSubmit={handleSendTest}>
                <div className="row" style={{ alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
                  <div style={{ flex: "1 1 280px" }}>
                    <Field label="Email de destino para o teste">
                      <input
                        id="notif-test-email"
                        type="email"
                        className="input"
                        required
                        value={testEmail}
                        onChange={(e) => setTestEmail(e.target.value)}
                        placeholder="seu-email@empresa.ao"
                      />
                    </Field>
                  </div>
                  <div style={{ marginBottom: "var(--np-space-4)" }}>
                    <Button type="submit" loading={testing} disabled={!testEmail.trim()}>
                      Testar ligação e enviar email
                    </Button>
                  </div>
                </div>

                {testError ? <ErrorNotice error={testError} /> : null}

                {testOutcome && (
                  <Alert
                    tone={testOutcome.status === "SENT" ? "success" : "warning"}
                    title={
                      testOutcome.status === "SENT"
                        ? `Entregue via ${notificationProviderLabel(testOutcome.providerUsed)}${testOutcome.failoverUsed ? " (com failover automático)" : ""}`
                        : `Envio adiado (${statusInfo("notification", testOutcome.status).label})`
                    }
                  >
                    {testOutcome.status === "SENT"
                      ? `Verifique a caixa de entrada de ${testEmail}.`
                      : `Código de diagnóstico: ${testOutcome.errorCode ?? "PROVIDER_UNAVAILABLE"}. A mensagem ficou guardada no histórico para reenvio automático.`}
                  </Alert>
                )}
              </form>
            </Section>
          )}

          <Section
            title="Histórico recente de notificações"
            description="Últimas 40 notificações registadas para esta organização, com transparência sobre o fornecedor utilizado e eventuais failovers."
            actions={
              <Button size="sm" onClick={() => void messagesReq.reload()}>
                Actualizar
              </Button>
            }
          >
            {messagesReq.error ? (
              <ErrorNotice error={messagesReq.error} onRetry={() => void messagesReq.reload()} />
            ) : (
              <DataTable
                rows={messagesReq.data}
                rowKey={(m) => m.id}
                empty={{
                  title: "Nenhuma notificação registada ainda.",
                  description: "Envie um email de teste acima ou aguarde novas vendas, encomendas ou marcações.",
                }}
                columns={[
                  {
                    key: "date",
                    header: "Data",
                    cell: (m) => <span className="mono subtle">{formatDateTime(m.sentAt ?? m.createdAt)}</span>,
                  },
                  {
                    key: "event",
                    header: "Evento",
                    wrap: true,
                    cell: (m) => (
                      <div className="stack-sm" style={{ gap: 2 }}>
                        <strong>{notificationEventLabel(m.eventType)}</strong>
                        <span className="subtle" style={{ fontSize: 12 }}>
                          {m.subject}
                        </span>
                      </div>
                    ),
                  },
                  {
                    key: "recipient",
                    header: "Destinatário",
                    wrap: true,
                    cell: (m) => (
                      <div className="stack-sm" style={{ gap: 2 }}>
                        <span>{m.recipientEmail}</span>
                        <span className="subtle" style={{ fontSize: 11 }}>
                          {m.recipientRole === "CUSTOMER"
                            ? "Cliente final"
                            : m.recipientRole === "MERCHANT"
                              ? "Equipa da loja"
                              : "Plataforma"}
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
                          <Badge tone={info.tone}>{info.label}</Badge>
                          {m.lastErrorCode && m.status !== "SENT" && (
                            <span className="subtle mono" style={{ fontSize: 11 }}>
                              {m.lastErrorCode}
                            </span>
                          )}
                        </div>
                      );
                    },
                  },
                ]}
              />
            )}
          </Section>
        </>
      )}
    </div>
  );
}
