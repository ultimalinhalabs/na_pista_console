import { callNaPista, callNaPistaPage, type PageResult } from "./naPistaClient";
import type { Category, Visibility } from "./types";

export function listCategories(organizationId: string, filters: { status?: "ACTIVE" | "ARCHIVED"; limit?: number } = {}) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.limit) params.set("limit", String(filters.limit));
  const qs = params.toString();
  return callNaPista<Category[]>("GET", `/organizations/${organizationId}/categories${qs ? `?${qs}` : ""}`);
}

export function listCategoriesPage(
  organizationId: string,
  filters: { status?: "ACTIVE" | "ARCHIVED"; page?: number; pageSize?: number; sort?: "createdAt" | "name"; order?: "asc" | "desc" } = {},
): Promise<PageResult<Category>> {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.page) params.set("page", String(filters.page));
  if (filters.pageSize) params.set("pageSize", String(filters.pageSize));
  if (filters.sort) params.set("sort", filters.sort);
  if (filters.order) params.set("order", filters.order);
  const qs = params.toString();
  return callNaPistaPage<Category>(`/organizations/${organizationId}/categories${qs ? `?${qs}` : ""}`);
}

export function createCategory(organizationId: string, input: { name: string; description?: string; visibility?: Visibility; slug?: string }) {
  return callNaPista<Category>("POST", `/organizations/${organizationId}/categories`, input);
}

export function archiveCategory(organizationId: string, categoryId: string) {
  return callNaPista<Category>("DELETE", `/organizations/${organizationId}/categories/${categoryId}`);
}

export function updateCategory(
  organizationId: string,
  categoryId: string,
  patch: { name?: string; description?: string | null; status?: "ACTIVE" | "ARCHIVED"; visibility?: Visibility; slug?: string | null },
) {
  return callNaPista<Category>("PATCH", `/organizations/${organizationId}/categories/${categoryId}`, patch);
}
