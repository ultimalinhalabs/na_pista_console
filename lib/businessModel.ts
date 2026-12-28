export type BusinessModel = "PRODUCTS" | "SERVICES" | "HYBRID";

export interface BusinessModelOption {
  value: BusinessModel;
  label: string;
  shortLabel: string;
  summary: string;
  modulesHint: string;
}

export const BUSINESS_MODEL_OPTIONS: readonly BusinessModelOption[] = [
  {
    value: "PRODUCTS",
    label: "Venda de Produtos",
    shortLabel: "Produtos",
    summary: "Lojas, padarias, pastelarias, supermercados, restaurantes e retalho.",
    modulesHint: "Activa Produtos, Categorias, Inventário, Pedidos, Loja Online, Pagamentos GPO e Clientes.",
  },
  {
    value: "SERVICES",
    label: "Prestação de Serviços",
    shortLabel: "Serviços",
    summary: "Barbearias, salões, clínicas, estética, consultorias e oficinas.",
    modulesHint: "Activa Serviços, Profissionais, Horários, Marcações e Clientes.",
  },
  {
    value: "HYBRID",
    label: "Produtos e Serviços",
    shortLabel: "Produtos e Serviços",
    summary: "Empresas que vendem artigos físicos e também fazem agendamentos de serviços.",
    modulesHint: "Apresenta todos os módulos de comércio e agenda disponíveis no seu plano.",
  },
] as const;

export function businessModelLabel(model: BusinessModel | undefined | null): string {
  return BUSINESS_MODEL_OPTIONS.find((o) => o.value === model)?.label ?? "Produtos e Serviços";
}

export function businessModelShortLabel(model: BusinessModel | undefined | null): string {
  return BUSINESS_MODEL_OPTIONS.find((o) => o.value === model)?.shortLabel ?? "Produtos e Serviços";
}

export function includesProducts(model: BusinessModel | undefined | null): boolean {
  return !model || model === "PRODUCTS" || model === "HYBRID";
}

export function includesServices(model: BusinessModel | undefined | null): boolean {
  return !model || model === "SERVICES" || model === "HYBRID";
}
