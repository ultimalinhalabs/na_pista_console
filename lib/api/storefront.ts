import { callNaPista } from "./naPistaClient";
import type { FulfillmentMethod, LogisticsDistanceRange, LogisticsPolicy, ProductImage, Storefront, StorefrontLocation, StorefrontMediaItem } from "./types";

export function getStorefront(organizationId: string) {
  return callNaPista<Storefront | null>("GET", `/organizations/${organizationId}/storefront`);
}

export interface UpsertStorefrontInput {
  handle: string;
  name: string;
  status: "DRAFT" | "LIVE" | "PAUSED";
  appearance?: Record<string, unknown>;
  fulfillmentMethods?: FulfillmentMethod[];
  pickupInstructions?: string | null;
  paymentNotice?: string | null;
}

export function upsertStorefront(organizationId: string, input: UpsertStorefrontInput) {
  return callNaPista<Storefront>("PUT", `/organizations/${organizationId}/storefront`, input);
}

export function listStorefrontLocations(organizationId: string) {
  return callNaPista<StorefrontLocation[]>("GET", `/organizations/${organizationId}/storefront/locations`);
}

export interface UpsertLocationInput {
  name: string;
  phone?: string | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  openingHours?: { days: number[]; opens: string; closes: string }[];
  timezone?: string;
  status?: "ACTIVE" | "INACTIVE";
  position?: number;
}

export function upsertStorefrontLocation(organizationId: string, slug: string, input: UpsertLocationInput) {
  return callNaPista<StorefrontLocation>("PUT", `/organizations/${organizationId}/storefront/locations/${encodeURIComponent(slug)}`, input);
}

export function listStorefrontMedia(organizationId: string) {
  return callNaPista<StorefrontMediaItem[]>("GET", `/organizations/${organizationId}/storefront/media`);
}

export function uploadStorefrontMedia(
  organizationId: string,
  role: "LOGO" | "HERO",
  input: { contentType: "image/jpeg" | "image/png" | "image/webp"; data: string; alt: string },
) {
  return callNaPista<{ image: ProductImage; changed: boolean }>("PUT", `/organizations/${organizationId}/storefront/media/${role}`, input);
}

export function removeStorefrontMedia(organizationId: string, role: "LOGO" | "HERO") {
  return callNaPista<{ removed: boolean }>("DELETE", `/organizations/${organizationId}/storefront/media/${role}`);
}

export interface UpsertLogisticsPolicyInput {
  enabled: boolean;
  deliveryResponsibility: "COMPANY" | "PLATFORM";
  baseFee: string;
  pricePerKm: string;
  minimumOrderValue?: string | null;
  freeShippingThreshold?: string | null;
  maxRadiusKm: number;
  estimatedDeliveryMinutes: number;
  roadFactor: number;
  ranges: Omit<LogisticsDistanceRange, "id">[];
}

export function getStorefrontLogistics(organizationId: string) {
  return callNaPista<LogisticsPolicy | null>("GET", `/organizations/${organizationId}/storefront/logistics`);
}

export function upsertStorefrontLogistics(organizationId: string, input: UpsertLogisticsPolicyInput) {
  return callNaPista<LogisticsPolicy>("PUT", `/organizations/${organizationId}/storefront/logistics`, input);
}
