import { callNaPista } from "./naPistaClient";
import type { AuditEvent } from "./types";

export function listAuditEvents(
  organizationId: string,
  filters: { resourceType?: string; resourceId?: string; pageSize?: number } = {},
) {
  const params = new URLSearchParams();
  if (filters.resourceType) params.set("resourceType", filters.resourceType);
  if (filters.resourceId) params.set("resourceId", filters.resourceId);
  if (filters.pageSize) params.set("pageSize", String(filters.pageSize));
  const qs = params.toString();
  return callNaPista<AuditEvent[]>("GET", `/organizations/${organizationId}/audit${qs ? `?${qs}` : ""}`);
}
