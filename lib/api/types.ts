export type Visibility = "PRIVATE" | "PUBLIC";

export interface Category {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  status: "ACTIVE" | "ARCHIVED";
  visibility?: Visibility;
  slug?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  organizationId: string;
  name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  status: "ACTIVE" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
}

export type ProductUnit = "UNIT" | "KG" | "G" | "L" | "ML";

export interface ProductPrimaryImage {
  id: string;
  mime: string;
  width: number;
  height: number;
  alt: string;
  fit: "cover" | "contain";
  version: string;
  publicUrl: string | null;
}

export interface ProductImage {
  id: string;
  mime: string;
  width: number;
  height: number;
  byteSize: number;
  sha256: string;
  alt: string;
  fit: "cover" | "contain";
  publicUrl: string | null;
  createdAt: string;
}

export interface ProductVariant {
  id: string;
  organizationId: string;
  productId: string;
  slug: string;
  label: string;
  sizeAmount: string;
  sizeUnit: ProductUnit;
  price: string | null;
  status: "ACTIVE" | "ARCHIVED";
  visibility: Visibility;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  organizationId: string;
  categoryId: string | null;
  name: string;
  description: string | null;
  unit: ProductUnit;
  /** ADR-031: nullable — a Product without a price cannot be added to an Order yet. */
  price: string | null;
  status: "ACTIVE" | "ARCHIVED";
  visibility?: Visibility;
  slug?: string | null;
  primaryImage?: ProductPrimaryImage | null;
  variantCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryBalance {
  id: string;
  organizationId: string;
  productId: string;
  quantity: string;
  productName: string;
  productUnit: ProductUnit;
  productStatus: "ACTIVE" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
}

export type StockMovementType = "RECEIPT" | "ADJUSTMENT_IN" | "ADJUSTMENT_OUT";

export interface StockMovement {
  id: string;
  organizationId: string;
  inventoryId: string;
  productId: string;
  type: StockMovementType;
  quantity: string;
  reason: string | null;
  actorType: "user" | "service";
  actorId: string;
  createdAt: string;
}

/** F23 (ADR-032) + ADR-066: DRAFT (backoffice) or SUBMITTED (storefront) -> CONFIRMED -> COMPLETED | CANCELED. */
export type OrderStatus = "DRAFT" | "SUBMITTED" | "CONFIRMED" | "COMPLETED" | "CANCELED";
export type OrderChannel = "BACKOFFICE" | "STOREFRONT";
export type FulfillmentMethod = "PICKUP" | "DELIVERY";

export interface OrderItem {
  id: string;
  organizationId: string;
  orderId: string;
  productId: string;
  /** ADR-031: a snapshot taken when the item was added — never the Product's current name. */
  productName: string;
  variantId?: string | null;
  variantSnapshot?: { slug: string; label: string; sizeAmount: string; sizeUnit: string } | null;
  quantity: string;
  /** ADR-031: a snapshot taken when the item was added — never the Product's current price. */
  unitPrice: string;
  subtotal: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderLocationSnapshot {
  slug: string;
  name: string;
  phone: string | null;
  address?: string | null;
  autoSelected?: boolean;
  distanceKm?: number | null;
}

export interface DeliveryAddressSnapshot {
  label: string;
  line1: string;
  district?: string | null;
  municipality: string;
  province: string;
  reference?: string | null;
  latitude: number;
  longitude: number;
  locationAccuracy: "EXACT" | "ESTIMATED" | "USER_CONFIRMED";
}

export interface FreightQuoteSnapshot {
  deliveryResponsibility: "COMPANY" | "PLATFORM";
  distanceKm: number | null;
  deliveryFee: string;
  estimatedDeliveryMinutes: number | null;
  pricingModel: "PICKUP" | "FREE_SHIPPING" | "RANGE" | "PER_KM";
  isFreeShipping: boolean;
  appliedRangeId?: string | null;
  originLocationSlug?: string | null;
  originLocationName?: string | null;
  autoSelectedLocation: boolean;
  provider: string;
  calculatedAt: string;
}

export interface Order {
  id: string;
  organizationId: string;
  customerId: string | null;
  status: OrderStatus;
  channel?: OrderChannel;
  storefrontId?: string | null;
  publicId?: string | null;
  customerContact?: { name: string; phone: string; email?: string | null } | null;
  fulfillment?: FulfillmentMethod | null;
  customerNote?: string | null;
  storefrontLocationId?: string | null;
  locationSnapshot?: OrderLocationSnapshot | null;
  deliveryAddressSnapshot?: DeliveryAddressSnapshot | null;
  freightQuoteSnapshot?: FreightQuoteSnapshot | null;
  paymentStatus?: "NOT_REQUIRED" | "PENDING" | "PAID" | "FAILED" | "REFUNDED";
  paymentMethod?: "PAY_ON_DELIVERY" | "PAY_AT_PICKUP" | "ONLINE_PENDING" | null;
  submittedAt?: string | null;
  /** ADR-030: a creation-time snapshot of the Organization's operating currency (AOA in this phase). */
  currency: string;
  subtotal: string;
  shippingFee?: string;
  total: string;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface AuditEvent {
  id: string;
  organizationId: string;
  actorType: string;
  actorId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface Storefront {
  id: string;
  organizationId: string;
  handle: string;
  name: string;
  status: "DRAFT" | "LIVE" | "PAUSED";
  appearance: Record<string, unknown>;
  fulfillmentMethods: FulfillmentMethod[];
  pickupInstructions: string | null;
  paymentNotice: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StorefrontMediaItem extends ProductImage {
  role: "LOGO" | "HERO";
}

export interface StorefrontLocation {
  id: string;
  organizationId: string;
  storefrontId: string;
  slug: string;
  name: string;
  phone: string | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  openingHours: { days: number[]; opens: string; closes: string }[];
  timezone: string;
  status: "ACTIVE" | "INACTIVE";
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface LogisticsDistanceRange {
  id?: string;
  minKm: number;
  maxKm: number;
  fee: string;
  estimatedDeliveryMinutes?: number | null;
}

export interface LogisticsPolicy {
  id: string;
  organizationId: string;
  storefrontId: string;
  enabled: boolean;
  deliveryResponsibility: "COMPANY" | "PLATFORM";
  baseFee: string;
  pricePerKm: string;
  minimumOrderValue: string | null;
  freeShippingThreshold: string | null;
  maxRadiusKm: number;
  estimatedDeliveryMinutes: number;
  roadFactor: number;
  ranges: LogisticsDistanceRange[];
  updatedAt: string;
}

/** The list endpoint returns Orders without their items (F22/F21 list-view convention). */
export type OrderSummary = Omit<Order, "items">;

/** F24A/ADR-033: Service is deliberately NOT a Product clone — no categoryId/unit, has durationMinutes. */
export interface Service {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  /** ADR-034: a plain integer — never a decimal string, unlike money/quantity fields. */
  durationMinutes: number;
  /** ADR-034: nullable — a Service without a price is a valid catalog state ("not yet priced"). */
  price: string | null;
  status: "ACTIVE" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
}

/** F25A/ADR-036: Professional is deliberately NOT a Product/Service clone and NOT a Platform User — no userId. */
export interface Professional {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  phone: string | null;
  email: string | null;
  status: "ACTIVE" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
}

/** ADR-037: a Service a Professional is associated with, joined with display fields (name/duration/price/status) — never a raw FK on either side. */
export interface AssociatedService {
  id: string;
  name: string;
  durationMinutes: number;
  price: string | null;
  status: "ACTIVE" | "ARCHIVED";
  associatedAt: string;
}

/** ADR-040: `null` means "not configured yet" — never a silent default (server/browser/UTC). IANA identifier only, e.g. "Africa/Luanda". */
/** Na Pista ADR-070 — one entitlement per module (catalog = products/categories/stock; services = services/professionals/schedules/appointments). */
export interface OrganizationModules {
  catalog: boolean;
  orders: boolean;
  customers: boolean;
  services: boolean;
}

export interface OrganizationSettings {
  organizationId: string;
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

/** ADR-039: one row per interval — wall-clock local time ("HH:mm"), no timezone attached. dayOfWeek: 0=Sunday..6=Saturday. */
export interface ScheduleRule {
  id: string;
  organizationId: string;
  professionalId: string;
  dayOfWeek: number;
  startLocalTime: string;
  endLocalTime: string;
  createdAt: string;
  updatedAt: string;
}

/** ADR-039: both times set = an available interval (fully replaces the weekly rule for that date); both `null` = a closed-marker (fully unavailable that date). */
export interface ScheduleException {
  id: string;
  organizationId: string;
  professionalId: string;
  date: string;
  startLocalTime: string | null;
  endLocalTime: string | null;
  createdAt: string;
}

export interface AvailabilityInterval {
  start: string;
  end: string;
}

export interface AvailabilityDay {
  date: string;
  workingIntervals: AvailabilityInterval[];
  /** Present only when a serviceId was supplied — advisory only, NOT a booking guarantee (no Appointment conflicts exist yet, ADR-041). */
  serviceStartTimes?: string[];
}

export interface Availability {
  timezone: string;
  days: AvailabilityDay[];
}

/** ADR-043 + ADR-048 (F28B): SCHEDULED (created directly) -> COMPLETED | CANCELED | NO_SHOW, all terminal. Only CANCELED releases the time slot. */
export type AppointmentStatus = "SCHEDULED" | "COMPLETED" | "CANCELED" | "NO_SHOW";

/**
 * ADR-042: one Customer, one Professional, one Service, one absolute
 * `[startAt, endAt)` interval (ISO-8601 UTC instants — display them in the
 * ORGANIZATION timezone, never the browser's). `serviceName`/
 * `servicePrice`/`currency` are booking-time snapshots; `durationMinutes`
 * is derived (`endAt - startAt`), frozen at booking.
 */
export interface Appointment {
  id: string;
  organizationId: string;
  customerId: string;
  professionalId: string;
  serviceId: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  status: AppointmentStatus;
  serviceName: string;
  servicePrice: string | null;
  currency: string;
  notes: string | null;
  cancellationReason: string | null;
  canceledAt: string | null;
  completedAt: string | null;
  noShowAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** ADR-040/044: bookable = F26 working start times − occupying appointments. ADVISORY — a slot can still be lost to a concurrent booking (409 APPOINTMENT_CONFLICT). */
export interface BookableSlot {
  localStartTime: string;
  startAt: string;
  endAt: string;
}

export interface BookableSlots {
  timezone: string;
  date: string;
  serviceId: string;
  durationMinutes: number;
  slots: BookableSlot[];
}
