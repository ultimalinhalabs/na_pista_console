import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import OrganizationPlanPage from "./page";
import type { Plan, Subscription } from "../../../../../lib/api/subscriptions";

vi.mock("next/navigation", () => ({ useParams: () => ({ organizationId: "org-a" }) }));

const subsApi = vi.hoisted(() => ({
  listPublicPlans: vi.fn(),
  getOrganizationSubscription: vi.fn(),
  selectOrganizationSubscription: vi.fn(),
  cancelOrganizationSubscription: vi.fn(),
  getOrganizationEntitlements: vi.fn(),
}));
vi.mock("../../../../../lib/api/subscriptions", () => subsApi);

const { useSessionMock } = vi.hoisted(() => ({ useSessionMock: vi.fn() }));
vi.mock("../../../../../lib/session/SessionContext", () => ({ useSession: useSessionMock }));

function asRole(roleKey: string) {
  useSessionMock.mockReturnValue({
    identity: { userId: "u-1", memberships: [{ organizationId: "org-a", roleKey, status: "active" }] },
  });
}

const catalogPlan: Plan = {
  id: "plan-1",
  key: "LOCAL_CATALOGO",
  name: "Catálogo & Pedidos",
  description: "Para negócios de produtos.",
  status: "ACTIVE",
  isPublic: true,
  currency: null,
  priceMinor: null,
  billingPeriodDays: 30,
  trialDays: 14,
  entitlements: [
    { key: "catalog.enabled", valueType: "BOOLEAN", value: true },
    { key: "orders.enabled", valueType: "BOOLEAN", value: true },
    { key: "products.max", valueType: "LIMIT", value: 100 },
  ],
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

const paidPlan: Plan = {
  ...catalogPlan,
  id: "plan-2",
  key: "ENTERPRISE",
  name: "Empresarial",
  trialDays: 0,
  currency: "AOA",
  priceMinor: 2500000,
};

function makeSub(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: "sub-1",
    organizationId: "org-a",
    planId: "plan-1",
    planKey: "LOCAL_CATALOGO",
    planName: "Catálogo & Pedidos",
    status: "TRIALING",
    entitlementSnapshot: catalogPlan.entitlements,
    currentPeriodStart: "2026-10-01T00:00:00Z",
    currentPeriodEnd: null,
    trialEndsAt: "2026-10-15T00:00:00Z",
    canceledAt: null,
    suspendedAt: null,
    cancelReason: null,
    createdAt: "2026-10-01T00:00:00Z",
    updatedAt: "2026-10-01T00:00:00Z",
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  asRole("OWNER");
  subsApi.listPublicPlans.mockResolvedValue([catalogPlan, paidPlan]);
  subsApi.getOrganizationSubscription.mockResolvedValue(null);
  subsApi.getOrganizationEntitlements.mockResolvedValue({
    application: { key: "NA_PISTA", name: "Na Pista" },
    subscription: null,
    entitlements: [],
  });
});

describe("OrganizationPlanPage", () => {
  it("OWNER selects a trial plan and sees immediate TRIALING status + modules", async () => {
    subsApi.selectOrganizationSubscription.mockResolvedValue(makeSub({ status: "TRIALING" }));
    subsApi.getOrganizationEntitlements.mockResolvedValueOnce({ application: { key: "NA_PISTA", name: "Na Pista" }, subscription: null, entitlements: [] }).mockResolvedValueOnce({
      application: { key: "NA_PISTA", name: "Na Pista" },
      subscription: { id: "sub-1", status: "TRIALING", planKey: "LOCAL_CATALOGO" },
      entitlements: [{ key: "catalog.enabled", value: true }],
    });

    render(<OrganizationPlanPage />);
    expect(await screen.findByText("Catálogo & Pedidos")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Iniciar período experimental" }));
    await waitFor(() => expect(subsApi.selectOrganizationSubscription).toHaveBeenCalledWith("org-a", "LOCAL_CATALOGO"));
    expect(await screen.findByText("Período experimental activo")).toBeInTheDocument();
  });

  it("selecting a non-trial plan enters honest PENDING state awaiting activation (never simulated payment)", async () => {
    subsApi.selectOrganizationSubscription.mockResolvedValue(
      makeSub({ planId: "plan-2", planKey: "ENTERPRISE", planName: "Empresarial", status: "PENDING", trialEndsAt: null }),
    );
    render(<OrganizationPlanPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Aderir a este plano" }));
    await waitFor(() => expect(subsApi.selectOrganizationSubscription).toHaveBeenCalledWith("org-a", "ENTERPRISE"));
    expect(await screen.findByText("A aguardar activação")).toBeInTheDocument();
  });

  it("OWNER can cancel a live subscription after confirmation", async () => {
    subsApi.getOrganizationSubscription.mockResolvedValue(makeSub({ status: "ACTIVE" }));
    subsApi.cancelOrganizationSubscription.mockResolvedValue(makeSub({ status: "CANCELED", canceledAt: "2026-10-05T00:00:00Z" }));

    render(<OrganizationPlanPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar subscrição" }));
    const dialog = screen.getByRole("dialog", { name: "Cancelar subscrição?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancelar subscrição" }));
    await waitFor(() => expect(subsApi.cancelOrganizationSubscription).toHaveBeenCalledWith("org-a", undefined));
    expect(await screen.findByText("Cancelada")).toBeInTheDocument();
  });

  it("STAFF is denied access; ADMIN sees read-only view without subscribe buttons", async () => {
    asRole("STAFF");
    const { unmount } = render(<OrganizationPlanPage />);
    expect(screen.getByText("Sem permissão")).toBeInTheDocument();
    expect(subsApi.listPublicPlans).not.toHaveBeenCalled();
    unmount();

    asRole("ADMIN");
    render(<OrganizationPlanPage />);
    expect(await screen.findByText("Só leitura")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Iniciar período experimental" })).not.toBeInTheDocument();
  });
});
