import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import OrganizationPaymentsPage from "./page";
import type { OrganizationGpoOverview } from "../../../../lib/api/payments";

vi.mock("next/navigation", () => ({ useParams: () => ({ organizationId: "org-a" }) }));

const paymentsApi = vi.hoisted(() => ({
  getOrganizationGpoOverview: vi.fn(),
  listOrganizationLedger: vi.fn(),
  listOrganizationPaymentIntents: vi.fn(),
  subscribeOrganizationGpo: vi.fn(),
  cancelOrganizationGpo: vi.fn(),
  getOrganizationPaymentIntent: vi.fn(),
  formatAoaDecimal: (value: string | number | null | undefined) => `${Number(value ?? 0).toFixed(2)} Kz`,
}));
vi.mock("../../../../lib/api/payments", () => paymentsApi);

const { useSessionMock } = vi.hoisted(() => ({ useSessionMock: vi.fn() }));
vi.mock("../../../../lib/session/SessionContext", () => ({ useSession: useSessionMock }));

function asRole(roleKey: string) {
  useSessionMock.mockReturnValue({
    identity: { userId: "u-1", memberships: [{ organizationId: "org-a", roleKey, status: "active" }] },
  });
}

const sampleOverview: OrganizationGpoOverview = {
  gatewayConfigured: true,
  provider: "EMIS_GPO",
  subscription: null,
  ownGpoIntegration: null,
  plans: [
    {
      id: "gp-1",
      key: "GPO_FREE",
      name: "GPO Grátis (20%)",
      description: "Sem mensalidade fixa.",
      monthlyPriceMinor: 0,
      monthlyPriceFormatted: "0.00",
      currency: "AOA",
      billingPeriodDays: null,
      billingModel: "MONTHLY",
      commissionRateBps: 2000,
      commissionPercent: 20,
      status: "ACTIVE",
      position: 1,
    },
    {
      id: "gp-2",
      key: "GPO_10K",
      name: "GPO 10.000 Kz (15%)",
      description: "Taxa de 15%.",
      monthlyPriceMinor: 1000000,
      monthlyPriceFormatted: "10000.00",
      currency: "AOA",
      billingPeriodDays: 30,
      billingModel: "MONTHLY",
      commissionRateBps: 1500,
      commissionPercent: 15,
      status: "ACTIVE",
      position: 2,
    },
    {
      id: "gp-3",
      key: "GPO_20K",
      name: "GPO 20.000 Kz (10%)",
      description: "Taxa de 10%.",
      monthlyPriceMinor: 2000000,
      monthlyPriceFormatted: "20000.00",
      currency: "AOA",
      billingPeriodDays: 30,
      billingModel: "MONTHLY",
      commissionRateBps: 1000,
      commissionPercent: 10,
      status: "ACTIVE",
      position: 3,
    },
    {
      id: "gp-4",
      key: "GPO_50K",
      name: "GPO 50.000 Kz (5%)",
      description: "Taxa de 5%.",
      monthlyPriceMinor: 5000000,
      monthlyPriceFormatted: "50000.00",
      currency: "AOA",
      billingPeriodDays: 30,
      billingModel: "MONTHLY",
      commissionRateBps: 500,
      commissionPercent: 5,
      status: "ACTIVE",
      position: 4,
    },
    {
      id: "gp-5",
      key: "GPO_OWN_INTEGRATION",
      name: "Integração GPO Próprio",
      description: "Integre o seu próprio terminal EMIS GPO (0% comissão por venda, SLA 15 dias).",
      monthlyPriceMinor: 10000000,
      monthlyPriceFormatted: "100000.00",
      currency: "AOA",
      billingPeriodDays: null,
      billingModel: "ONE_TIME_INTEGRATION",
      commissionRateBps: 0,
      commissionPercent: 0,
      status: "ACTIVE",
      position: 5,
    },
  ],
  ledgerSummary: {
    currency: "AOA",
    paidOrdersCount: 1,
    totalGross: "10000.00",
    totalPlatformFees: "1000.00",
    totalMerchantNet: "9000.00",
    pendingPayoutNet: "9000.00",
    settledPayoutNet: "0.00",
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  asRole("OWNER");
  paymentsApi.getOrganizationGpoOverview.mockResolvedValue(sampleOverview);
  paymentsApi.listOrganizationLedger.mockResolvedValue([
    {
      id: "led-1",
      orderId: "ord-1",
      orderPublicId: "NP-TEST-1234",
      paymentTransactionId: "tx-1",
      gpoPlanKey: "GPO_20K",
      currency: "AOA",
      grossAmount: "10000.00",
      commissionRateBps: 1000,
      commissionPercent: 10,
      platformFeeAmount: "1000.00",
      merchantNetAmount: "9000.00",
      payoutStatus: "PENDING_PAYOUT",
      settledToMerchantAt: null,
      createdAt: "2026-12-27T10:00:00Z",
    },
  ]);
  paymentsApi.listOrganizationPaymentIntents.mockResolvedValue([]);
});

describe("OrganizationPaymentsPage (EMIS GPO)", () => {
  it("renders all 4 commercial GPO tiers and activates GPO_FREE immediately on click", async () => {
    paymentsApi.subscribeOrganizationGpo.mockResolvedValue({
      mode: "ACTIVATED_IMMEDIATELY",
      subscription: {
        id: "sub-gpo-1",
        organizationId: "org-a",
        gpoPlanId: "gp-1",
        gpoPlanKey: "GPO_FREE",
        gpoPlanName: "GPO Grátis (20%)",
        commissionRateBps: 2000,
        commissionPercent: 20,
        monthlyPriceMinor: 0,
        monthlyPriceFormatted: "0.00",
        currency: "AOA",
        status: "ACTIVE",
        isCurrentlyActive: true,
        currentPeriodStart: "2026-12-27T10:00:00Z",
        currentPeriodEnd: null,
        activatedAt: "2026-12-27T10:00:00Z",
        canceledAt: null,
        updatedAt: "2026-12-27T10:00:00Z",
      },
      paymentIntent: null,
      session: null,
    });

    render(<OrganizationPaymentsPage />);
    expect(await screen.findByText("GPO Grátis (20%)")).toBeInTheDocument();
    expect(screen.getByText("GPO 10.000 Kz (15%)")).toBeInTheDocument();
    expect(screen.getByText("GPO 20.000 Kz (10%)")).toBeInTheDocument();
    expect(screen.getByText("GPO 50.000 Kz (5%)")).toBeInTheDocument();
    expect(screen.getByText("NP-TEST-1234")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Activar grátis (20%)" }));
    await waitFor(() => expect(paymentsApi.subscribeOrganizationGpo).toHaveBeenCalledWith("org-a", "GPO_FREE"));
  });

  it("opens EMIS GPO WebFrame modal when paying for a paid GPO tier (20k / 10%)", async () => {
    paymentsApi.subscribeOrganizationGpo.mockResolvedValue({
      mode: "PAYMENT_REQUIRED",
      subscription: null,
      paymentIntent: {
        id: "int-20k",
        organizationId: "org-a",
        domain: "PLATFORM_BILLING",
        purpose: "GPO_ADDON",
        targetId: "gp-3",
        provider: "EMIS_GPO",
        saleReference: "NPG1234567890AB",
        currency: "AOA",
        amount: "20000.00",
        commissionRateBps: 0,
        platformFeeAmount: "0.00",
        merchantNetAmount: "0.00",
        status: "AWAITING_PAYMENT",
        externalTransactionId: null,
        metadata: {},
        paidAt: null,
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        createdAt: new Date().toISOString(),
      },
      session: {
        provider: "EMIS_GPO",
        purchaseTokenId: "tok-gpo-20k",
        iframeUrl: "https://pagamentonline.emis.co.ao/online-payment-gateway/portal/frame?token=tok-gpo-20k",
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        timeToLiveSeconds: 300,
        allowedPostMessageOrigins: ["https://pagamentonline.emis.co.ao"],
        minFrameWidth: 562,
        minFrameHeight: 816,
      },
    });

    render(<OrganizationPaymentsPage />);
    const buttons = await screen.findAllByRole("button", { name: "Pagar e activar (EMIS GPO)" });
    await userEvent.click(buttons[1]!); // GPO_20K is the 2nd paid button (after 10K)
    await waitFor(() => expect(paymentsApi.subscribeOrganizationGpo).toHaveBeenCalledWith("org-a", "GPO_20K"));
    expect(await screen.findByTitle("Pagamento EMIS GPO NPG1234567890AB")).toBeInTheDocument();
  });

  it("requires both EMIS authorization and non-refundable 15-day SLA confirmations before paying 100.000 Kz for Own GPO integration", async () => {
    paymentsApi.subscribeOrganizationGpo.mockResolvedValue({
      mode: "PAYMENT_REQUIRED",
      subscription: null,
      ownGpoIntegration: null,
      paymentIntent: {
        id: "int-own-100k",
        organizationId: "org-a",
        domain: "PLATFORM_BILLING",
        purpose: "GPO_ADDON",
        targetId: "gp-5",
        provider: "EMIS_GPO",
        saleReference: "NPGOWN100KREF01",
        currency: "AOA",
        amount: "100000.00",
        commissionRateBps: 0,
        platformFeeAmount: "0.00",
        merchantNetAmount: "0.00",
        status: "AWAITING_PAYMENT",
        externalTransactionId: null,
        metadata: {},
        paidAt: null,
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        createdAt: new Date().toISOString(),
      },
      session: {
        provider: "EMIS_GPO",
        purchaseTokenId: "tok-own-100k",
        iframeUrl: "https://pagamentonline.emis.co.ao/online-payment-gateway/portal/frame?token=tok-own-100k",
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        timeToLiveSeconds: 300,
        allowedPostMessageOrigins: ["https://pagamentonline.emis.co.ao"],
        minFrameWidth: 562,
        minFrameHeight: 816,
      },
    });

    render(<OrganizationPaymentsPage />);
    const openBtn = await screen.findByRole("button", { name: /Contratar integração/i });
    await userEvent.click(openBtn);

    const dialog = screen.getByRole("dialog", { name: /Contratar Integração GPO Próprio/i });
    const payBtn = within(dialog).getByRole("button", { name: /Pagar 100000\.00 Kz via EMIS GPO/i });
    expect(payBtn).toBeDisabled();

    const checkboxes = within(dialog).getAllByRole("checkbox");
    await userEvent.click(checkboxes[0]!);
    expect(payBtn).toBeDisabled();
    await userEvent.click(checkboxes[1]!);
    expect(payBtn).toBeEnabled();

    await userEvent.click(payBtn);
    await waitFor(() =>
      expect(paymentsApi.subscribeOrganizationGpo).toHaveBeenCalledWith(
        "org-a",
        "GPO_OWN_INTEGRATION",
        expect.objectContaining({
          confirmEmisAuthorization: true,
          acceptNonRefundableSlaTerms: true,
        }),
      ),
    );
  });

  it("denies STAFF access to payments page", () => {
    asRole("STAFF");
    render(<OrganizationPaymentsPage />);
    expect(screen.getByText("Sem permissão")).toBeInTheDocument();
    expect(paymentsApi.getOrganizationGpoOverview).not.toHaveBeenCalled();
  });
});
