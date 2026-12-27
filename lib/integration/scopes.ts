import type { ServiceScope } from "../api/platform";
import { allEndpoints, scopesOf } from "./apiCatalog";

export interface ScopeGroup {
  domain: string;
  label: string;
  scopes: (ServiceScope & { usage: string; forIntegrations: boolean })[];
}

const DOMAIN_LABELS: Record<string, string> = {
  catalog: "Catálogo e operação",
  customer: "Clientes (dados pessoais)",
  order: "Pedidos",
  appointment: "Marcações",
  usage: "Utilização",
  event: "Eventos",
  report: "Relatórios",
};

const ACTION: Record<string, string> = { read: "leitura", write: "escrita", create: "criação" };

/**
 * Explains each REAL scope Na Pista allows for local `npk_` service credentials
 * (list comes from GET /v1/service-scopes — never invented here) by what it
 * unlocks in the Na Pista API, derived from the route catalog (ADR-072/078).
 */
export function describeScope(key: string): { usage: string; forIntegrations: boolean } {
  const endpoints = allEndpoints().filter((e) => scopesOf(e).includes(key));
  if (endpoints.length > 0) {
    const action = ACTION[key.split(".")[1] ?? ""] ?? "acesso";
    const modules = [...new Set(endpoints.map((e) => e.id.split(".")[0]))].join(", ");
    return { usage: `${action} em ${endpoints.length} endpoints da Na Pista API (${modules})`, forIntegrations: true };
  }
  return { usage: "Não é verificado por nenhum endpoint da Na Pista API.", forIntegrations: false };
}

export function groupScopes(scopes: ServiceScope[]): ScopeGroup[] {
  const groups = new Map<string, ScopeGroup>();
  for (const scope of scopes) {
    const domain = scope.key.split(".")[0] ?? scope.key;
    const group = groups.get(domain) ?? { domain, label: DOMAIN_LABELS[domain] ?? domain, scopes: [] };
    group.scopes.push({ ...scope, ...describeScope(scope.key) });
    groups.set(domain, group);
  }
  return [...groups.values()].sort((a, b) => Number(b.scopes.some((s) => s.forIntegrations)) - Number(a.scopes.some((s) => s.forIntegrations)) || a.domain.localeCompare(b.domain));
}
