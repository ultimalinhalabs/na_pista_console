"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "../../lib/session/SessionContext";
import { acceptMyInvitation, declineMyInvitation, listMyInvitations, type OrganizationInvitation } from "../../lib/api/platform";
import { useAsync } from "../../lib/useAsync";
import { ROLE_LABELS, statusInfo } from "../../lib/status";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Data";
import { EmptyState, ErrorNotice, Skeleton } from "../../components/ui/Feedback";

export default function InvitationsPage() {
  const { loading, authenticated, identity, refreshIdentity, signOut } = useSession();
  const router = useRouter();
  const invitations = useAsync(() => listMyInvitations(), [], { enabled: authenticated });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);

  useEffect(() => {
    if (!loading && !authenticated) router.replace("/login");
  }, [loading, authenticated, router]);

  if (loading) {
    return (
      <main className="container" role="status" aria-live="polite">
        <span className="sr-only">A carregar…</span>
        <Skeleton width={220} height={22} />
      </main>
    );
  }
  if (!authenticated || !identity) return null;

  const pending = (invitations.data ?? []).filter((i) => i.status === "pending");

  async function handleAccept(invitation: OrganizationInvitation) {
    setBusyId(invitation.id);
    setActionError(null);
    try {
      await acceptMyInvitation(invitation.id);
      await refreshIdentity();
      router.push(`/o/${invitation.organizationId}`);
    } catch (err) {
      setActionError(err);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDecline(invitation: OrganizationInvitation) {
    setBusyId(invitation.id);
    setActionError(null);
    try {
      const updated = await declineMyInvitation(invitation.id);
      invitations.setData((invitations.data ?? []).map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setActionError(err);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="container" style={{ maxWidth: 720 }}>
      <div className="row" style={{ marginBottom: "var(--np-space-6)" }}>
        <Link href="/" className="brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/mark-sm.png" alt="" width={22} height={26} />
          Na Pista
        </Link>
        <span className="spacer" />
        <Link href="/" className="muted" style={{ fontSize: 13 }}>
          Organizações
        </Link>
        <span className="subtle truncate" style={{ maxWidth: 200 }}>
          {identity.email}
        </span>
        <Button size="sm" onClick={signOut}>
          Sair
        </Button>
      </div>

      <h1 style={{ fontSize: 22, marginBottom: "var(--np-space-2)" }}>Convites pendentes</h1>
      <p className="muted" style={{ marginTop: 0, marginBottom: "var(--np-space-5)" }}>
        Convites enviados para <strong>{identity.email}</strong> para integrar equipas no Na Pista.
      </p>

      {actionError ? <ErrorNotice error={actionError} /> : null}
      {invitations.error ? (
        <ErrorNotice error={invitations.error} />
      ) : invitations.loading && !invitations.data ? (
        <Skeleton height={80} />
      ) : pending.length === 0 ? (
        <EmptyState
          title="Sem convites pendentes"
          description="Não tens convites por responder neste momento."
          action={<Link href="/">Voltar às tuas organizações</Link>}
        />
      ) : (
        <ul className="stack-sm" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {pending.map((inv) => (
            <li key={inv.id} className="card row" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <div className="stack-sm" style={{ gap: 2 }}>
                <div className="row">
                  <strong>{inv.organizationName ?? inv.organizationId}</strong>
                  <Badge tone={statusInfo("invitation", inv.status).tone}>{statusInfo("invitation", inv.status).label}</Badge>
                </div>
                <span className="muted" style={{ fontSize: 13 }}>
                  Papel proposto: <strong>{ROLE_LABELS[inv.roleKey] ?? inv.roleKey}</strong> · Expira em {inv.expiresAt.slice(0, 10)}
                </span>
              </div>
              <div className="row">
                <Button size="sm" variant="primary" loading={busyId === inv.id} disabled={busyId !== null} onClick={() => handleAccept(inv)}>
                  Aceitar
                </Button>
                <Button size="sm" variant="danger" disabled={busyId !== null} onClick={() => handleDecline(inv)}>
                  Recusar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
