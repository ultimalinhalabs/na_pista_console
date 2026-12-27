"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "../lib/session/SessionContext";
import { createOrganization, listMyInvitations } from "../lib/api/platform";
import { useAsync } from "../lib/useAsync";
import { ROLE_LABELS, statusInfo } from "../lib/status";
import { Button, ButtonLink } from "../components/ui/Button";
import { Badge } from "../components/ui/Data";
import { Alert, EmptyState, ErrorNotice, Skeleton } from "../components/ui/Feedback";
import { Field } from "../components/ui/Form";
import { Modal } from "../components/ui/Overlay";

/** Standalone Organization Picker & Merchant Onboarding Entry. */
export default function HomePage() {
  const { loading, authenticated, identity, refreshIdentity, signOut } = useSession();
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  const invitations = useAsync(
    async () => {
      try {
        return await listMyInvitations();
      } catch {
        return [];
      }
    },
    [],
    { enabled: authenticated },
  );

  useEffect(() => {
    if (!loading && !authenticated) router.replace("/login");
  }, [loading, authenticated, router]);

  useEffect(() => {
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("new") === "1") {
      setCreating(true);
    }
  }, []);

  if (loading) {
    return (
      <main className="container" role="status" aria-live="polite">
        <span className="sr-only">A carregar…</span>
        <Skeleton width={220} height={22} />
      </main>
    );
  }
  if (!authenticated || !identity) return null;

  const activeMemberships = identity.memberships.filter((m) => m.status === "active");
  const pendingInvitations = (invitations.data ?? []).filter((i) => i.status === "pending");

  return (
    <main className="container" style={{ maxWidth: 760 }}>
      <div className="row" style={{ marginBottom: "var(--np-space-6)" }}>
        <span className="brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/mark-sm.png" alt="" width={22} height={26} />
          Na Pista
        </span>
        <span className="spacer" />
        {identity.isPlatformAdmin && (
          <ButtonLink href="/admin" size="sm">
            Administração
          </ButtonLink>
        )}
        <Link href="/invitations" className="muted" style={{ fontSize: 13 }}>
          Convites{pendingInvitations.length > 0 ? ` (${pendingInvitations.length})` : ""}
        </Link>
        <span className="subtle truncate" style={{ maxWidth: 220 }}>
          {identity.email}
        </span>
        <Button size="sm" onClick={signOut}>
          Sair
        </Button>
      </div>

      {pendingInvitations.length > 0 && (
        <Alert tone="info" title={`Tens ${pendingInvitations.length} convite${pendingInvitations.length === 1 ? "" : "s"} pendente${pendingInvitations.length === 1 ? "" : "s"}`}>
          Foste convidado para integrar uma organização no Na Pista. <Link href="/invitations">Ver e responder aos convites</Link>.
        </Alert>
      )}

      <div className="row" style={{ marginBottom: "var(--np-space-4)", justifyContent: "space-between" }}>
        <h1 style={{ fontSize: 22 }}>As tuas organizações</h1>
        <Button variant="primary" onClick={() => setCreating(true)}>
          + Nova organização
        </Button>
      </div>

      {activeMemberships.length === 0 ? (
        <EmptyState
          title="Ainda não tens nenhuma organização"
          description="Cria a tua primeira empresa no Na Pista para escolher um plano, activar módulos e começar a gerir o teu catálogo ou serviços."
          action={
            <Button variant="primary" onClick={() => setCreating(true)}>
              Criar primeira organização
            </Button>
          }
        />
      ) : (
        <ul className="stack-sm" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {activeMemberships.map((m) => (
            <li key={m.membershipId}>
              <Link href={`/o/${m.organizationId}`} className="card row" style={{ color: "inherit" }}>
                <span className="truncate" style={{ flex: 1, fontWeight: 500 }}>
                  {m.organizationName}
                </span>
                {m.organization?.status === "suspended" && <Badge tone={statusInfo("organization", "SUSPENDED").tone}>Suspensa</Badge>}
                <span className="badge">{ROLE_LABELS[m.roleKey] ?? m.roleKey}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {creating && (
        <CreateOrganizationModal
          onClose={() => setCreating(false)}
          onCreated={async (organizationId) => {
            setCreating(false);
            await refreshIdentity();
            router.push(`/o/${organizationId}/settings/plan?onboarding=1`);
          }}
        />
      )}
    </main>
  );
}

function CreateOrganizationModal({ onClose, onCreated }: { onClose: () => void; onCreated: (organizationId: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const org = await createOrganization({
        name: name.trim(),
        ...(slug.trim() ? { slug: slug.trim().toLowerCase() } : {}),
      });
      await onCreated(org.id);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Nova organização" description="Cria a tua empresa no Na Pista. Ficarás automaticamente como Proprietário e poderás escolher o plano de seguida.">
      <form onSubmit={submit}>
        <Field label="Nome da empresa">
          <input id="org-name" className="input" required maxLength={200} placeholder="Ex.: Padaria O Partir do Pão" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Identificador (slug, opcional)" hint="Gerado automaticamente a partir do nome se deixares em branco. Apenas letras minúsculas, números e hífen.">
          <input id="org-slug" className="input" maxLength={80} placeholder="ex.: o-partir-do-pao" value={slug} onChange={(e) => setSlug(e.target.value)} />
        </Field>
        {error ? <ErrorNotice error={error} /> : null}
        <div className="modal-footer">
          <Button onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={busy} disabled={name.trim().length === 0}>
            Criar e escolher plano
          </Button>
        </div>
      </form>
    </Modal>
  );
}
