"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { useSession } from "../../../../../lib/session/SessionContext";
import { platformRoleCan } from "../../../../../lib/platformPermissions";
import { createApiKey, listApiKeys, listApplicationScopes, revokeApiKey, type ApiKey, type CreatedApiKey } from "../../../../../lib/api/platform";
import { groupScopes } from "../../../../../lib/integration/scopes";
import { useAsync } from "../../../../../lib/useAsync";
import { statusInfo } from "../../../../../lib/status";
import { useOrganizationTimezone } from "../../../../../lib/appointments/components";
import { localDateTime } from "../../../../../lib/datetime";
import { PageHeader, Section } from "../../../../../components/patterns/Page";
import { Badge, CopyButton, DataTable } from "../../../../../components/ui/Data";
import { Alert, ErrorNotice, PermissionDenied, Skeleton } from "../../../../../components/ui/Feedback";
import { Button } from "../../../../../components/ui/Button";
import { ConfirmDialog, Modal } from "../../../../../components/ui/Overlay";
import { Field } from "../../../../../components/ui/Form";
import { useToast } from "../../../../../components/ui/Toast";

function withoutSecret(key: CreatedApiKey): ApiKey {
  return {
    id: key.id,
    organizationId: key.organizationId,
    name: key.name,
    status: key.status,
    createdAt: key.createdAt,
    updatedAt: key.updatedAt,
    expiresAt: key.expiresAt,
    revokedAt: key.revokedAt,
    scopes: key.scopes,
  };
}

function formatDate(iso: string | null, timezone: string | null) {
  if (!iso) return "—";
  return timezone ? localDateTime(iso, timezone) : iso.slice(0, 16).replace("T", " ") + " UTC";
}

/**
 * Standalone Na Pista Credentials (`npk_<id>.<secret>`).
 * List/create/revoke directly against Na Pista API (`/v1/organizations/:id/api-keys`).
 * The plaintext token exists only in the create response: shown once in a dialog,
 * never stored in storage or in the list state.
 */
export default function CredentialsPage() {
  const params = useParams<{ organizationId: string }>();
  const org = params.organizationId;
  const { identity } = useSession();
  const roleKey = identity?.memberships.find((m) => m.organizationId === org)?.roleKey;
  const canRead = platformRoleCan(roleKey, "api_key.read");
  const canManage = platformRoleCan(roleKey, "api_key.manage");
  const tz = useOrganizationTimezone(org);
  const toast = useToast();

  const keys = useAsync(() => listApiKeys(org), [org], { enabled: canRead });
  const scopes = useAsync(listApplicationScopes, []);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CreatedApiKey | null>(null);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);

  if (!canRead) {
    return (
      <div>
        <PageHeader title="Credenciais" breadcrumbs={[{ label: "Integrações", href: `/o/${org}/integrations` }, { label: "Credenciais" }]} />
        <PermissionDenied action="Só Proprietários e Administradores podem ver as credenciais desta organização (permissão api_key.read)." />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Credenciais"
        description="Credenciais de serviço locais (npk_) para integrações, websites externos e automações. Cada credencial pertence exclusivamente a esta organização."
        breadcrumbs={[{ label: "Integrações", href: `/o/${org}/integrations` }, { label: "Credenciais" }]}
        actions={
          canManage ? (
            <Button variant="primary" onClick={() => setCreating(true)}>
              Nova credencial
            </Button>
          ) : undefined
        }
      />

      {!canManage && (
        <Alert tone="info" title="Só leitura">
          Apenas o Proprietário da organização pode criar ou revogar credenciais.
        </Alert>
      )}

      <Section title="Credenciais da Na Pista">
        {keys.error ? (
          <ErrorNotice error={keys.error} />
        ) : (
          <DataTable
            rows={keys.data}
            rowKey={(k) => k.id}
            empty={{ title: "Ainda não existem credenciais.", description: canManage ? "Cria uma credencial com catalog.read/catalog.write para ligar a tua própria interface." : undefined }}
            columns={[
              { key: "name", header: "Nome", wrap: true, cell: (k) => <strong>{k.name}</strong> },
              { key: "id", header: "Identificador", cell: (k) => <code className="mono">npk_{k.id.slice(0, 8)}…</code> },
              { key: "status", header: "Estado", cell: (k) => <Badge tone={statusInfo("credential", k.status).tone}>{statusInfo("credential", k.status).label}</Badge> },
              { key: "scopes", header: "Âmbitos", wrap: true, cell: (k) => (k.scopes.length ? k.scopes.map((s) => <code key={s} className="mono" style={{ marginRight: 6 }}>{s}</code>) : <span className="subtle">nenhum</span>) },
              { key: "created", header: "Criada", cell: (k) => formatDate(k.createdAt, tz.timezone) },
              { key: "expires", header: "Expira", cell: (k) => formatDate(k.expiresAt, tz.timezone) },
              {
                key: "actions",
                header: "Acções",
                srHeader: true,
                cell: (k) =>
                  canManage && k.status === "ACTIVE" ? (
                    <Button size="sm" variant="danger" onClick={() => setRevoking(k)}>
                      Revogar
                    </Button>
                  ) : null,
              },
            ]}
          />
        )}
        <p className="result-limit">
          Cada credencial é guardada apenas sob a forma de hash SHA-256 na base de dados do Na Pista e é válida apenas nesta instância e para esta organização.
        </p>
      </Section>

      <Section title="Âmbitos (scopes)" description="Lista de âmbitos suportados pelas credenciais do Na Pista e o que cada um desbloqueia na API.">
        {scopes.error ? (
          <ErrorNotice error={scopes.error} />
        ) : !scopes.data ? (
          <Skeleton height={80} />
        ) : (
          <div className="stack">
            {groupScopes(scopes.data.scopes).map((group) => (
              <div key={group.domain} className="card">
                <div style={{ fontWeight: 600, marginBottom: 8 }}>{group.label}</div>
                <ul className="stack-sm" style={{ listStyle: "none", margin: 0, padding: 0 }}>
                  {group.scopes.map((s) => (
                    <li key={s.key}>
                      <code className="mono">{s.key}</code> <span className="muted">— {s.description}</span>
                      <div className="subtle" style={{ fontSize: 12 }}>
                        {s.usage}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Section>

      {canManage && creating && (
        <CreateCredentialDialog
          organizationId={org}
          availableScopes={scopes.data?.scopes.map((s) => s.key) ?? []}
          onClose={() => setCreating(false)}
          onCreated={(key) => {
            setCreating(false);
            setCreated(key);
            keys.setData([withoutSecret(key), ...(keys.data ?? [])]);
          }}
        />
      )}

      <Modal
        open={created !== null}
        onClose={() => setCreated(null)}
        title="Credencial criada"
        description="Este segredo só será mostrado uma vez. Copia-o agora e guarda-o num local seguro (gestor de segredos). Se o perderes, revoga esta credencial e cria outra."
        footer={
          <Button variant="primary" onClick={() => setCreated(null)}>
            Já guardei o segredo
          </Button>
        }
      >
        {created && (
          <div className="stack-sm">
            <div className="secret-box">
              <code data-testid="credential-secret">{created.token}</code>
              <CopyButton value={created.token} />
            </div>
            <span className="subtle" style={{ fontSize: 12 }}>
              Usa-o como <code className="mono">Authorization: Bearer &lt;segredo&gt;</code>. Âmbitos: {created.scopes.join(", ") || "nenhum"}.
            </span>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        title="Revogar credencial?"
        description="Qualquer integração que use esta credencial deixa de funcionar imediatamente. A revogação não pode ser desfeita."
        confirmLabel="Revogar"
        onConfirm={async () => {
          if (!revoking) return;
          const updated = await revokeApiKey(org, revoking.id);
          keys.setData((keys.data ?? []).map((k) => (k.id === updated.id ? { ...k, ...updated } : k)));
          toast.success("Credencial revogada.");
        }}
      />
    </div>
  );
}

function CreateCredentialDialog({ organizationId, availableScopes, onClose, onCreated }: { organizationId: string; availableScopes: string[]; onClose: () => void; onCreated: (key: CreatedApiKey) => void }) {
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<string[]>(["catalog.read"]);
  const [expiresAt, setExpiresAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onCreated(
        await createApiKey(organizationId, {
          name: name.trim(),
          scopes: selected,
          ...(expiresAt ? { expiresAt: new Date(`${expiresAt}T23:59:59Z`).toISOString() } : {}),
        }),
      );
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Nova credencial" description="Escolhe um nome identificativo e apenas os âmbitos de que a integração precisa (menor privilégio).">
      <form onSubmit={submit}>
        <Field label="Nome da credencial">
          <input id="credential-name" className="input" required maxLength={120} placeholder="Ex.: Storefront / Website" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <fieldset style={{ border: 0, padding: 0, margin: "0 0 var(--np-space-3)" }}>
          <legend className="muted" style={{ fontSize: 13, marginBottom: 6 }}>
            Âmbitos
          </legend>
          {availableScopes.length === 0 && <Skeleton height={40} />}
          {availableScopes.map((scope) => (
            <label key={scope} className="checkbox-row" style={{ marginBottom: 6 }}>
              <input
                type="checkbox"
                checked={selected.includes(scope)}
                onChange={(e) => setSelected((current) => (e.target.checked ? [...current, scope] : current.filter((s) => s !== scope)))}
              />
              <code className="mono">{scope}</code>
            </label>
          ))}
        </fieldset>
        <Field label="Expira em (opcional)" hint="Sem data, a credencial não expira — revoga-a quando deixar de ser usada.">
          <input id="credential-expires" type="date" className="input" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
        </Field>
        {error ? <ErrorNotice error={error} /> : null}
        <div className="modal-footer">
          <Button onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={busy} disabled={selected.length === 0 || name.trim().length === 0}>
            Criar credencial
          </Button>
        </div>
      </form>
    </Modal>
  );
}
