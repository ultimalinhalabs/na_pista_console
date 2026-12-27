"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  formatAoaDecimal,
  getOrganizationPaymentIntent,
  type PaymentIntent,
  type PaymentSession,
} from "../../lib/api/payments";
import { statusInfo } from "../../lib/status";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Data";
import { Alert } from "../ui/Feedback";
import { Modal } from "../ui/Overlay";

interface GpoWebframeModalProps {
  open: boolean;
  organizationId: string;
  title: string;
  subtitle?: string;
  intent: PaymentIntent | null;
  session: PaymentSession | null;
  onClose: () => void;
  onPaid: (paidIntent: PaymentIntent) => void | Promise<void>;
}

function formatRemaining(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Integrated EMIS GPO WebFrame modal (modeled on production EMIS GPO protocol).
 * SECURITY INVARIANT: browser `postMessage` from EMIS origins is treated ONLY as a UX signal
 * to trigger immediate server polling — NEVER as authoritative payment confirmation.
 */
export function GpoWebframeModal({
  open,
  organizationId,
  title,
  subtitle,
  intent,
  session,
  onClose,
  onPaid,
}: GpoWebframeModalProps) {
  const [currentIntent, setCurrentIntent] = useState<PaymentIntent | null>(intent);
  const [checking, setChecking] = useState(false);
  const [gatewaySignaled, setGatewaySignaled] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(session?.timeToLiveSeconds ?? 300);
  const settledFiredRef = useRef(false);

  useEffect(() => {
    setCurrentIntent(intent);
    setGatewaySignaled(false);
    settledFiredRef.current = false;
    if (session) {
      const secs = Math.max(0, Math.floor((new Date(session.expiresAt).getTime() - Date.now()) / 1000));
      setRemainingSeconds(secs);
    }
  }, [intent, session, open]);

  const pollStatus = useCallback(async () => {
    if (!open || !intent) return;
    setChecking(true);
    try {
      const fresh = await getOrganizationPaymentIntent(organizationId, intent.id);
      setCurrentIntent(fresh);
      if (fresh.status === "PAID" && !settledFiredRef.current) {
        settledFiredRef.current = true;
        await onPaid(fresh);
      }
    } catch {
      // Transient polling errors do not break the payment window; user can retry or wait for next tick.
    } finally {
      setChecking(false);
    }
  }, [open, intent, organizationId, onPaid]);

  // Countdown timer
  useEffect(() => {
    if (!open || !session || currentIntent?.status === "PAID" || currentIntent?.status === "FAILED") return;
    const timer = window.setInterval(() => {
      const secs = Math.max(0, Math.floor((new Date(session.expiresAt).getTime() - Date.now()) / 1000));
      setRemainingSeconds(secs);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, session, currentIntent?.status]);

  // Authoritative server polling every 3s while awaiting confirmation
  useEffect(() => {
    if (!open || !intent) return;
    if (currentIntent?.status === "PAID" || currentIntent?.status === "FAILED" || currentIntent?.status === "EXPIRED") {
      return;
    }
    const poller = window.setInterval(() => {
      void pollStatus();
    }, 3000);
    return () => window.clearInterval(poller);
  }, [open, intent, currentIntent?.status, pollStatus]);

  // EMIS GPO WebFrame postMessage listener (UI signal ONLY — triggers immediate server poll!)
  useEffect(() => {
    if (!open || !session) return;
    const allowed = new Set(session.allowedPostMessageOrigins);
    function onMessage(event: MessageEvent) {
      if (!allowed.has(event.origin)) return;
      setGatewaySignaled(true);
      void pollStatus();
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [open, session, pollStatus]);

  const status = currentIntent?.status ?? "AWAITING_PAYMENT";
  const badge = statusInfo("payment_intent", status);
  const expired = remainingSeconds <= 0 && status !== "PAID";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={subtitle}
      size="lg"
      footer={
        <>
          <Button onClick={() => void pollStatus()} loading={checking} disabled={status === "PAID"}>
            Verificar estado no servidor
          </Button>
          <Button variant={status === "PAID" ? "primary" : "secondary"} onClick={onClose}>
            {status === "PAID" ? "Concluir" : "Fechar janela"}
          </Button>
        </>
      }
    >
      {currentIntent && (
        <div className="stack">
          <div
            className="row"
            style={{
              justifyContent: "space-between",
              padding: "10px 14px",
              borderRadius: 10,
              background: "var(--surface-subtle, rgba(0,0,0,0.03))",
              border: "1px solid var(--border)",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <div className="stack-sm" style={{ gap: 2 }}>
              <span className="subtle" style={{ fontSize: 12 }}>
                Montante a pagar (EMIS GPO · Multicaixa Express / QR)
              </span>
              <strong style={{ fontSize: 18 }}>{formatAoaDecimal(currentIntent.amount, currentIntent.currency)}</strong>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <span className="subtle mono" style={{ fontSize: 12 }}>
                Ref.: {currentIntent.saleReference}
              </span>
              <Badge tone={badge.tone}>{badge.label}</Badge>
              {status !== "PAID" && (
                <Badge tone={expired ? "danger" : "neutral"}>
                  {expired ? "Expirado" : `Expira em ${formatRemaining(remainingSeconds)}`}
                </Badge>
              )}
            </div>
          </div>

          {status === "PAID" ? (
            <Alert tone="success" title="Pagamento confirmado pelo servidor">
              O pagamento foi confirmado oficialmente via callback EMIS GPO (referência{" "}
              <span className="mono">{currentIntent.saleReference}</span>). A subscrição / serviço já foi activado.
            </Alert>
          ) : status === "FAILED" ? (
            <Alert tone="danger" title="Pagamento não concluído">
              O gateway EMIS GPO devolveu uma recusa ou cancelamento. Pode fechar esta janela e iniciar uma nova tentativa.
            </Alert>
          ) : expired ? (
            <Alert tone="warning" title="Sessão EMIS GPO expirada">
              O tempo limite desta sessão expirou. Se já autorizou no Multicaixa Express, clique em &ldquo;Verificar estado no servidor&rdquo;; caso contrário, feche e inicie uma nova tentativa.
            </Alert>
          ) : (
            <>
              {gatewaySignaled && (
                <Alert tone="info" title="Resposta recebida — a confirmar no servidor">
                  O gateway EMIS enviou uma notificação de interface. Aguarde uns segundos pela confirmação oficial do servidor Na Pista.
                </Alert>
              )}

              {session ? (
                <div
                  style={{
                    width: "100%",
                    display: "flex",
                    justifyContent: "center",
                    overflowX: "auto",
                    borderRadius: 12,
                    border: "1px solid var(--border)",
                    background: "#ffffff",
                  }}
                >
                  <iframe
                    src={session.iframeUrl}
                    title={`Pagamento EMIS GPO ${currentIntent.saleReference}`}
                    style={{
                      width: "100%",
                      minWidth: "min(100%, 562px)",
                      maxWidth: 640,
                      height: "min(72vh, 816px)",
                      minHeight: 540,
                      border: 0,
                    }}
                    allow="payment"
                    sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-top-navigation-by-user-activation"
                  />
                </div>
              ) : null}

              <p className="subtle" style={{ margin: 0, fontSize: 12 }}>
                Segurança: a activação é feita exclusivamente após validação server-to-server do callback EMIS GPO.
              </p>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
