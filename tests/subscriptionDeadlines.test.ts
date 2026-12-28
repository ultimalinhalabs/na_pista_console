import { describe, expect, it } from "vitest";
import type { OrganizationGpoSubscription } from "../lib/api/payments";
import type { Subscription } from "../lib/api/subscriptions";
import { evaluateGpoDeadline, evaluateSubscriptionDeadline, formatPtDate } from "../lib/subscriptionDeadlines";

function makeSub(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: "sub-1",
    organizationId: "org-1",
    planId: "plan-1",
    planKey: "PRO",
    planName: "Pró",
    status: "ACTIVE",
    entitlementSnapshot: null,
    currentPeriodStart: "2026-12-01T00:00:00.000Z",
    currentPeriodEnd: "2026-12-31T00:00:00.000Z",
    trialEndsAt: null,
    canceledAt: null,
    suspendedAt: null,
    cancelReason: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("subscriptionDeadlines", () => {
  it("formats ISO dates in dd/MM/yyyy", () => {
    expect(formatPtDate("2026-12-31T12:00:00.000Z")).toBe("31/12/2026");
    expect(formatPtDate(null)).toBe("—");
  });

  it("hides the global banner when an ACTIVE subscription has > 7 days left", () => {
    const info = evaluateSubscriptionDeadline(makeSub(), new Date("2026-12-10T12:00:00.000Z"));
    expect(info.urgency).toBe("ok");
    expect(info.showGlobalBanner).toBe(false);
    expect(info.daysRemaining).toBe(21);
    expect(info.badgeText).toBe("Faltam 21 dias");
    expect(info.elapsedPercent).toBeGreaterThan(25);
    expect(info.elapsedPercent).toBeLessThan(40);
  });

  it("shows a warning banner when ACTIVE subscription is within 7 days of expiry", () => {
    const info = evaluateSubscriptionDeadline(makeSub(), new Date("2026-12-26T12:00:00.000Z"));
    expect(info.urgency).toBe("soon");
    expect(info.tone).toBe("warning");
    expect(info.showGlobalBanner).toBe(true);
    expect(info.daysRemaining).toBe(5);
  });

  it("shows a danger banner when ACTIVE subscription is within 3 days of expiry", () => {
    const info = evaluateSubscriptionDeadline(makeSub(), new Date("2026-12-29T12:00:00.000Z"));
    expect(info.urgency).toBe("urgent");
    expect(info.tone).toBe("danger");
    expect(info.showGlobalBanner).toBe(true);
    expect(info.daysRemaining).toBe(2);
  });

  it("shows banner with remaining trial days when TRIALING", () => {
    const info = evaluateSubscriptionDeadline(
      makeSub({
        planKey: "TRIAL",
        planName: "Trial 7 Dias",
        status: "TRIALING",
        trialEndsAt: "2026-12-28T00:00:00.000Z",
        currentPeriodEnd: "2026-12-28T00:00:00.000Z",
      }),
      new Date("2026-12-23T00:00:00.000Z"),
    );
    expect(info.showGlobalBanner).toBe(true);
    expect(info.daysRemaining).toBe(5);
    expect(info.headline).toContain("Período experimental");
  });

  it("flags PENDING and SUSPENDED subscriptions prominently", () => {
    expect(evaluateSubscriptionDeadline(makeSub({ status: "PENDING" })).showGlobalBanner).toBe(true);
    const susp = evaluateSubscriptionDeadline(makeSub({ status: "SUSPENDED" }));
    expect(susp.showGlobalBanner).toBe(true);
    expect(susp.tone).toBe("danger");
  });

  it("evaluates free vs paid GPO add-on deadlines", () => {
    const freeGpo: OrganizationGpoSubscription = {
      id: "gpo-1",
      organizationId: "org-1",
      gpoPlanId: "gp-free",
      gpoPlanKey: "GPO_FREE",
      gpoPlanName: "GPO Grátis",
      commissionRateBps: 2000,
      commissionPercent: 20,
      monthlyPriceMinor: 0,
      monthlyPriceFormatted: "0.00",
      currency: "AOA",
      status: "ACTIVE",
      isCurrentlyActive: true,
      currentPeriodStart: "2026-12-01T00:00:00.000Z",
      currentPeriodEnd: null,
      activatedAt: "2026-12-01T00:00:00.000Z",
      canceledAt: null,
      updatedAt: "2026-12-01T00:00:00.000Z",
    };
    expect(evaluateGpoDeadline(freeGpo)?.dueDateLabel).toBe("Sem expiração");

    const paidGpo: OrganizationGpoSubscription = {
      ...freeGpo,
      gpoPlanKey: "GPO_20K",
      gpoPlanName: "GPO 20k",
      commissionRateBps: 1000,
      commissionPercent: 10,
      monthlyPriceMinor: 2000000,
      monthlyPriceFormatted: "20000.00",
      currentPeriodEnd: "2026-12-31T00:00:00.000Z",
    };
    const info = evaluateGpoDeadline(paidGpo, new Date("2026-12-28T00:00:00.000Z"));
    expect(info?.urgency).toBe("soon");
    expect(info?.daysRemaining).toBe(3);
  });
});
