"use client";

import { useParams } from "next/navigation";
import { NA_PISTA_API_URL } from "../../../../../lib/api/naPistaClient";
import { PageHeader, Section } from "../../../../../components/patterns/Page";
import { Badge, CopyButton, DetailList } from "../../../../../components/ui/Data";
import { Alert } from "../../../../../components/ui/Feedback";
import { environmentLabel } from "../../../../../components/shell/AppShell";

/**
 * Standalone Environments view — shows the actual runtime environment this
 * Console talks to (Na Pista API + OpenAPI specification URL), with zero
 * dependency on UL Platform service discovery.
 */
export default function EnvironmentsPage() {
  const params = useParams<{ organizationId: string }>();
  const org = params.organizationId;
  const current = environmentLabel(NA_PISTA_API_URL);
  const openApiUrl = NA_PISTA_API_URL ? `${NA_PISTA_API_URL}/openapi.json` : "";

  return (
    <div>
      <PageHeader
        title="Ambientes"
        description="Informação do ambiente autónomo do Na Pista ligado a esta consola."
        breadcrumbs={[{ label: "Integrações", href: `/o/${org}/integrations` }, { label: "Ambientes" }]}
      />

      <Section title="Instância activa">
        <div className="card">
          <DetailList
            items={[
              {
                label: "Ambiente",
                value: <Badge tone={current === "Local" ? "warning" : current === "Staging" ? "gold" : "success"}>{current ?? "Produção"}</Badge>,
              },
              {
                label: "Na Pista API",
                value: (
                  <span className="row">
                    <code className="mono break-all">{NA_PISTA_API_URL || "não configurado"}</code>
                    {NA_PISTA_API_URL && <CopyButton value={NA_PISTA_API_URL} />}
                  </span>
                ),
              },
              {
                label: "Especificação OpenAPI",
                value: openApiUrl ? (
                  <span className="row">
                    <code className="mono break-all">{openApiUrl}</code>
                    <CopyButton value={openApiUrl} />
                  </span>
                ) : (
                  "não configurado"
                ),
              },
            ]}
          />
        </div>
      </Section>

      <Alert tone="info" title="Credenciais e ambientes">
        Cada ambiente do Na Pista (Local, Staging, Produção) possui a sua própria base de dados e emite as suas próprias credenciais{" "}
        <code className="mono">npk_</code>. Uma credencial emitida num ambiente nunca é aceite noutro.
      </Alert>
    </div>
  );
}
