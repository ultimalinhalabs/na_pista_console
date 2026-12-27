"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useSession } from "../../../../../lib/session/SessionContext";
import { platformRoleCan } from "../../../../../lib/platformPermissions";
import { PageHeader, Section } from "../../../../../components/patterns/Page";
import { Alert, EmptyState, PermissionDenied } from "../../../../../components/ui/Feedback";

const PLANNED_EVENTS = [
  "order.created",
  "order.confirmed",
  "order.completed",
  "order.canceled",
  "appointment.created",
  "appointment.rescheduled",
  "appointment.canceled",
  "appointment.completed",
  "appointment.no_show",
];

/**
 * Standalone Webhooks view — honest status while Na Pista's own transactional
 * outbox & webhook delivery system (ADR-050 / standalone Phase 4) is built.
 * Zero calls to UL Platform and zero fake webhook management UI.
 */
export default function WebhooksPage() {
  const params = useParams<{ organizationId: string }>();
  const org = params.organizationId;
  const { identity } = useSession();
  const roleKey = identity?.memberships.find((m) => m.organizationId === org)?.roleKey;
  const canRead = platformRoleCan(roleKey, "webhook.read");
  const breadcrumbs = [{ label: "Integrações", href: `/o/${org}/integrations` }, { label: "Webhooks" }];

  if (!canRead) {
    return (
      <div>
        <PageHeader title="Webhooks" breadcrumbs={breadcrumbs} />
        <PermissionDenied action="Só Proprietários e Administradores podem consultar os webhooks desta organização (permissão webhook.read)." />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Webhooks"
        description="Notificações HTTPS assinadas para eventos de negócio do Na Pista."
        breadcrumbs={breadcrumbs}
      />

      <Alert tone="info" title="Publicação autónoma de eventos em preparação">
        O Na Pista opera agora de forma autónoma e deixou de depender do dispatcher externo de webhooks. O sistema próprio de outbox transaccional e entrega assinada (HMAC-SHA256)
        está previsto na próxima fase (ADR-050).
      </Alert>

      <Section title="Eventos previstos">
        <div className="card stack-sm">
          <div className="row" style={{ gap: 8 }}>
            {PLANNED_EVENTS.map((event) => (
              <code key={event} className="badge mono">
                {event}
              </code>
            ))}
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            Entretanto, integrações externas podem consultar directamente a <Link href={`/o/${org}/integrations/docs`}>API REST do Na Pista</Link> usando credenciais{" "}
            <code className="mono">npk_</code>.
          </p>
        </div>
      </Section>

      <EmptyState
        title="Gestão de webhooks ainda não disponível"
        description="Assim que o dispatcher autónomo do Na Pista estiver activo no backend, poderás registar e testar endpoints HTTPS nesta página."
      />
    </div>
  );
}
