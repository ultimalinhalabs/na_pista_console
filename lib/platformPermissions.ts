/**
 * UX-ONLY mirror of the Na Pista control-plane role → permission map for
 * organization capabilities (Team, Subscriptions, Credentials, Usage).
 * Source of truth: `na-pista/src/modules/organizations/` and `subscriptions/`.
 * This decides only what to SHOW; the Na Pista API enforces the real rule
 * and its 403 is always handled (same posture as lib/permissions.ts).
 */
const PLATFORM_ROLE_PERMISSIONS: Record<string, string[]> = {
  OWNER: [
    "organization.read", "organization.update",
    "membership.read", "membership.create", "membership.update", "membership.remove",
    "subscription.read", "subscription.manage", "entitlement.read", "usage.read",
    "api_key.read", "api_key.manage",
    "webhook.read", "webhook.manage",
  ],
  ADMIN: [
    "organization.read", "organization.update",
    "membership.read", "membership.create", "membership.update", "membership.remove",
    "subscription.read", "entitlement.read", "usage.read",
    "api_key.read",
    "webhook.read",
  ],
  MANAGER: ["organization.read", "membership.read", "subscription.read", "entitlement.read", "usage.read"],
  STAFF: ["organization.read", "membership.read"],
};

export function platformRoleCan(roleKey: string | undefined, permission: string): boolean {
  if (!roleKey) return false;
  return (PLATFORM_ROLE_PERMISSIONS[roleKey] ?? []).includes(permission);
}
