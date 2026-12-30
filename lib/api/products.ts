import { callNaPista, callNaPistaPage, getFreshAccessToken, NA_PISTA_API_URL, type PageResult } from "./naPistaClient";
import type { Product, ProductImage, ProductUnit, ProductVariant, Visibility } from "./types";

export type ProductSortField = "createdAt" | "name";

export interface ProductListFilters {
  status?: "ACTIVE" | "ARCHIVED";
  visibility?: Visibility;
  categoryId?: string;
  q?: string;
  limit?: number;
  page?: number;
  pageSize?: number;
  sort?: ProductSortField;
  order?: "asc" | "desc";
}

function productQueryParams(filters: ProductListFilters): string {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.visibility) params.set("visibility", filters.visibility);
  if (filters.categoryId) params.set("categoryId", filters.categoryId);
  if (filters.q) params.set("q", filters.q);
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.page) params.set("page", String(filters.page));
  if (filters.pageSize) params.set("pageSize", String(filters.pageSize));
  if (filters.sort) params.set("sort", filters.sort);
  if (filters.order) params.set("order", filters.order);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function listProducts(organizationId: string, filters: ProductListFilters = {}) {
  return callNaPista<Product[]>("GET", `/organizations/${organizationId}/products${productQueryParams(filters)}`);
}

export function listProductsPage(organizationId: string, filters: ProductListFilters = {}): Promise<PageResult<Product>> {
  return callNaPistaPage<Product>(`/organizations/${organizationId}/products${productQueryParams(filters)}`);
}

export function getProduct(organizationId: string, productId: string) {
  return callNaPista<Product>("GET", `/organizations/${organizationId}/products/${productId}`);
}

export interface CreateProductInput {
  name: string;
  description?: string;
  categoryId?: string;
  unit?: ProductUnit;
  price?: number | string;
  visibility?: Visibility;
  slug?: string;
}

export interface UpdateProductInput {
  name?: string;
  description?: string | null;
  categoryId?: string | null;
  status?: "ACTIVE" | "ARCHIVED";
  unit?: ProductUnit;
  price?: number | string | null;
  visibility?: Visibility;
  slug?: string | null;
}

export function createProduct(organizationId: string, input: CreateProductInput) {
  return callNaPista<Product>("POST", `/organizations/${organizationId}/products`, input);
}

export function updateProduct(organizationId: string, productId: string, patch: UpdateProductInput) {
  return callNaPista<Product>("PATCH", `/organizations/${organizationId}/products/${productId}`, patch);
}

export function archiveProduct(organizationId: string, productId: string) {
  return callNaPista<Product>("DELETE", `/organizations/${organizationId}/products/${productId}`);
}

// ---- ADR-063: Product primary image ----
export function getProductImage(organizationId: string, productId: string) {
  return callNaPista<ProductImage | null>("GET", `/organizations/${organizationId}/products/${productId}/image`);
}

export function uploadProductImage(
  organizationId: string,
  productId: string,
  input: { contentType: "image/jpeg" | "image/png" | "image/webp"; data: string; alt: string },
) {
  return callNaPista<{ image: ProductImage; changed: boolean }>("PUT", `/organizations/${organizationId}/products/${productId}/image`, input);
}

export function removeProductImage(organizationId: string, productId: string) {
  return callNaPista<{ removed: boolean }>("DELETE", `/organizations/${organizationId}/products/${productId}/image`);
}

/** Fetches tenant-scoped media bytes with the caller's Supabase bearer token and returns a local blob URL. */
export async function fetchTenantMediaBlobUrl(organizationId: string, mediaId: string, signal?: AbortSignal): Promise<string | null> {
  const token = await getFreshAccessToken(false);
  if (!token) return null;
  let res = await fetch(`${NA_PISTA_API_URL}/organizations/${organizationId}/media/${encodeURIComponent(mediaId)}/bytes`, {
    headers: { authorization: `Bearer ${token}` },
    signal,
  });
  if (res.status === 401) {
    const refreshed = await getFreshAccessToken(true);
    if (refreshed && refreshed !== token) {
      res = await fetch(`${NA_PISTA_API_URL}/organizations/${organizationId}/media/${encodeURIComponent(mediaId)}/bytes`, {
        headers: { authorization: `Bearer ${refreshed}` },
        signal,
      });
    }
  }
  if (!res.ok) return null;
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

// ---- ADR-069: Product variants / size options ----
export function listProductVariants(organizationId: string, productId: string) {
  return callNaPista<ProductVariant[]>("GET", `/organizations/${organizationId}/products/${productId}/variants`);
}

export interface CreateVariantInput {
  slug: string;
  label: string;
  sizeAmount: string | number;
  sizeUnit: ProductUnit;
  price?: string | number | null;
  visibility?: Visibility;
  position?: number;
}

export interface UpdateVariantInput {
  slug?: string;
  label?: string;
  sizeAmount?: string | number;
  sizeUnit?: ProductUnit;
  price?: string | number | null;
  status?: "ACTIVE" | "ARCHIVED";
  visibility?: Visibility;
  position?: number;
}

export function createProductVariant(organizationId: string, productId: string, input: CreateVariantInput) {
  return callNaPista<ProductVariant>("POST", `/organizations/${organizationId}/products/${productId}/variants`, input);
}

export function updateProductVariant(organizationId: string, productId: string, variantId: string, patch: UpdateVariantInput) {
  return callNaPista<ProductVariant>("PATCH", `/organizations/${organizationId}/products/${productId}/variants/${variantId}`, patch);
}
