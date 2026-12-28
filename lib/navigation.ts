import type { OrganizationModules } from "./api/types";
import { includesProducts, includesServices, type BusinessModel } from "./businessModel";
import { roleCan } from "./permissions";
import { platformRoleCan } from "./platformPermissions";

export type BusinessArea = "products" | "services";

export interface NavItem {
  label: string;
  /** path relative to /o/:organizationId ("" = overview) */
  path: string;
  /** Na Pista permission needed to show the item (UX only) */
  permission?: string;
  /** UL Platform permission needed to show the item (UX only) */
  platformPermission?: string;
  /** Na Pista module the organization's plan must enable (ADR-070; UX only — the API refuses anyway) */
  module?: keyof OrganizationModules;
  /** Operational area filter based on the organization's declared business model (PRODUCTS | SERVICES | HYBRID). */
  businessArea?: BusinessArea;
  /** extra words the command menu matches */
  keywords?: string;
}

export interface NavGroup {
  label: string | null;
  items: NavItem[];
}

/**
 * F29 information architecture — ONLY capabilities that exist in the real
 * APIs (docs/f29-ui-audit.md). Scheduling (weekly rules / exceptions /
 * availability) is per Professional in the API, so "Agenda" is a hub that
 * leads to each professional's schedule rather than a fake org calendar.
 */
export const NAV_GROUPS: NavGroup[] = [
  { label: null, items: [{ label: "Visão geral", path: "", keywords: "overview inicio dashboard home" }] },
  {
    label: "Operação",
    items: [
      { label: "Pedidos", path: "/orders", permission: "orders.read", module: "orders", businessArea: "products", keywords: "orders encomendas vendas" },
      { label: "Pagamentos (GPO)", path: "/payments", permission: "payments.read", businessArea: "products", keywords: "payments gpo emis multicaixa comissoes extracto" },
      { label: "Marcações", path: "/appointments", permission: "appointments.read", module: "services", businessArea: "services", keywords: "appointments agenda calendario booking" },
      { label: "Clientes", path: "/customers", permission: "customers.read", module: "customers", keywords: "customers" },
      { label: "Inventário", path: "/inventory", permission: "inventory.read", module: "catalog", businessArea: "products", keywords: "inventory stock" },
    ],
  },
  {
    label: "Catálogo",
    items: [
      { label: "Produtos", path: "/products", permission: "products.read", module: "catalog", businessArea: "products", keywords: "products imagens variantes" },
      { label: "Categorias", path: "/categories", permission: "categories.read", module: "catalog", businessArea: "products", keywords: "categories" },
      { label: "Loja Online", path: "/storefront", permission: "storefront.read", module: "catalog", businessArea: "products", keywords: "storefront loja publica vitrine pontos atendimento" },
      { label: "Serviços", path: "/services", permission: "services.read", module: "services", businessArea: "services", keywords: "services" },
      { label: "Profissionais", path: "/professionals", permission: "professionals.read", module: "services", businessArea: "services", keywords: "professionals staff equipa" },
    ],
  },
  {
    label: "Agenda",
    items: [{ label: "Horários e disponibilidade", path: "/scheduling", permission: "scheduling.read", module: "services", businessArea: "services", keywords: "scheduling horario disponibilidade excepcoes availability" }],
  },
  {
    label: "Integrações",
    items: [
      { label: "API", path: "/integrations", keywords: "api integration developer base url" },
      { label: "Credenciais", path: "/integrations/credentials", platformPermission: "api_key.read", keywords: "credentials api keys chaves scopes" },
      { label: "Ambientes", path: "/integrations/environments", keywords: "environments staging production endpoints" },
      { label: "Webhooks", path: "/integrations/webhooks", platformPermission: "webhook.read", keywords: "webhooks eventos events" },
      { label: "Documentação", path: "/integrations/docs", keywords: "documentation docs referencia endpoints" },
    ],
  },
  {
    label: "Definições",
    items: [
      { label: "Organização", path: "/settings", keywords: "settings organization timezone fuso horario modalidade" },
      { label: "Notificações", path: "/settings/notifications", permission: "notifications.read", keywords: "notifications email smtp brevo alertas clientes" },
      { label: "Plano e subscrição", path: "/settings/plan", platformPermission: "subscription.read", keywords: "plan subscription pacote subscricao modulos limites" },
      { label: "Equipa", path: "/settings/team", platformPermission: "membership.read", keywords: "team members membros roles" },
      { label: "Permissões", path: "/settings/permissions", keywords: "permissions roles papeis" },
    ],
  },
];

/**
 * ADR-070 module filter. `modules` null/undefined = not known (still loading, or the API could not answer): items
 * are filtered by role only — each page still gets the API's 403 ENTITLEMENT_REQUIRED if its module is not
 * contracted. Once known, modules the plan does not enable are hidden.
 */
export function moduleEnabled(module: keyof OrganizationModules | undefined, modules: OrganizationModules | null | undefined): boolean {
  return !module || !modules || modules[module];
}

export function businessAreaEnabled(area: BusinessArea | undefined, businessModel: BusinessModel | null | undefined): boolean {
  if (!area) return true;
  if (area === "products") return includesProducts(businessModel);
  return includesServices(businessModel);
}

export function visibleNav(
  roleKey: string | undefined,
  modules?: OrganizationModules | null,
  businessModel?: BusinessModel | null,
): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) =>
        (!item.permission || roleCan(roleKey, item.permission)) &&
        (!item.platformPermission || platformRoleCan(roleKey, item.platformPermission)) &&
        moduleEnabled(item.module, modules) &&
        businessAreaEnabled(item.businessArea, businessModel),
    ),
  })).filter((group) => group.items.length > 0);
}

/** Longest-prefix match so /products/123 highlights "Produtos" and /integrations/credentials beats /integrations. */
export function activeNavPath(pathname: string, organizationId: string): string | null {
  const base = `/o/${organizationId}`;
  if (!pathname.startsWith(base)) return null;
  const rest = pathname.slice(base.length) || "";
  const candidates = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.path)).filter((p) => (p === "" ? rest === "" || rest === "/" : rest === p || rest.startsWith(`${p}/`)));
  return candidates.sort((a, b) => b.length - a.length)[0] ?? null;
}
