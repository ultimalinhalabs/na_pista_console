import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PlatformAdminPage from "./page";
import type { AdminEntitlementDefinition, AdminOrganizationSummary } from "../../lib/api/admin";
import type { Plan } from "../../lib/api/subscriptions";

const { replaceMock } = vi.hoisted(() => ({ replaceMock: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: replaceMock, push: vi.fn() }) }));

const adminApi = vi.hoisted(() => ({
  listAdminEntitlementDefinitions: vi.fn(),
  listAdminPlans: vi.fn(),
  createAdminPlan: vi.fn(),
  updateAdminPlan: vi.fn(),
  listAdminOrganizations: vi.fn(),
  transitionAdminSubscription: vi.fn(),
  updateAdminOrganizationStatus: vi.fn(),
  listAdminGpoPlans: vi.fn(),
  updateAdminGpoPlan: vi.fn(),
  getAdminPaymentsOverview: vi.fn(),
  listAdminOwnGpoIntegrations: vi.fn(),
  activateAdminOwnGpoIntegration: vi.fn(),
  expireAdminOwnGpoIntegration: vi.fn(),
}));
vi.mock("../../lib/api/admin", () => adminApi);

const notificationsApi = vi.hoisted(() => ({
  getAdminNotificationsOverview: vi.fn(),
  retryAdminNotificationMessage: vi.fn(),
  sendAdminPlatformTestEmail: vi.fn(),
}));
vi.mock("../../lib/api/notifications", async () => {
  const actual = await vi.importActual<typeof import("../../lib/api/notifications")>("../../lib/api/notifications");
  return {
    ...actual,
    ...notificationsApi,
  };
});

const { useSessionMock } = vi.hoisted(() => ({ useSessionMock: vi.fn() }));
vi.mock("../../lib/session/SessionContext", () => ({ useSession: useSessionMock }));

const DEFINITIONS: AdminEntitlementDefinition[] = [
  { key: "catalog.enabled", valueType: "BOOLEAN", requires: [], description: "Products, categories, inventory" },
  { key: "orders.enabled", valueType: "BOOLEAN", requires: ["catalog.enabled"], description: "Orders" },
  { key: "customers.enabled", valueType: "BOOLEAN", requires: [], description: "Customers" },
  { key: "services.enabled", valueType: "BOOLEAN", requires: ["customers.enabled"], description: "Services" },
  { key: "products.max", valueType: "LIMIT", requires: [], description: "Max products" },
];

const PLAN: Plan = {
  id: "plan-1",
  key: "LOCAL_CATALOGO",
  name: "Catálogo Local",
  description: "Plano de catálogo",
  status: "ACTIVE",
  isPublic: true,
  currency: null,
  priceMinor: null,
  billingPeriodDays: 30,
  trialDays: 14,
  entitlements: [
    { key: "catalog.enabled", valueType: "BOOLEAN", value: true },
    { key: "orders.enabled", valueType: "BOOLEAN", value: true },
  ],
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

const ORG: AdminOrganizationSummary = {
  id: "org-1",
  name: "Padaria Nova",
  slug: "padaria-nova",
  status: "ACTIVE",
  activeMemberCount: 2,
  subscription: {
    id: "sub-1",
    planId: "plan-1",
    planKey: "LOCAL_CATALOGO",
    planName: "Catálogo Local",
    status: "PENDING",
    currentPeriodEnd: null,
    trialEndsAt: null,
  },
  modules: { catalog: false, orders: false, customers: false, services: false },
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  useSessionMock.mockReturnValue({
    loading: false,
    authenticated: true,
    identity: { userId: "admin-1", email: "admin@napista.ao", isPlatformAdmin: true, memberships: [] },
    signOut: vi.fn(),
  });
  adminApi.listAdminEntitlementDefinitions.mockResolvedValue(DEFINITIONS);
  adminApi.listAdminPlans.mockResolvedValue([PLAN]);
  adminApi.listAdminOrganizations.mockResolvedValue([ORG]);
  adminApi.listAdminGpoPlans.mockResolvedValue([
    {
      id: "gpo-1",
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
  ]);
  adminApi.listAdminOwnGpoIntegrations.mockResolvedValue([]);
  adminApi.getAdminPaymentsOverview.mockResolvedValue({
    gatewayConfigured: true,
    settledByPurpose: [],
    activeGpoOrganizationsByTier: [],
    commerceLedgerTotals: { totalGross: "0.00", totalPlatformFees: "0.00", totalMerchantNet: "0.00" },
  });
  notificationsApi.getAdminNotificationsOverview.mockResolvedValue({
    usageDate: "2026-12-28",
    primaryProvider: "brevo",
    platformAlertEmails: ["napista.ao@gmail.com"],
    senderDefaults: { fromName: "Na Pista", fromEmail: "napista.ao@gmail.com", replyToEmail: null },
    brevo: {
      configured: true,
      sentToday: 240,
      failedToday: 1,
      softLimit: 260,
      dailyLimit: 300,
      remainingBeforeSoftLimit: 20,
      remainingHard: 60,
    },
    platformSmtp: {
      configured: true,
      host: "smtp.gmail.com",
      sentToday: 5,
      failedToday: 0,
      failoversToday: 2,
    },
    statusCounts: { SENT: 245, DEAD_LETTER: 1 },
    recentMessages: [
      {
        id: "msg-dead-1",
        organizationId: "org-1",
        scope: "PLATFORM",
        eventType: "PLATFORM_OWN_GPO_PAID_ADMIN_SLA",
        priority: "CRITICAL",
        recipientEmail: "napista.ao@gmail.com",
        recipientName: null,
        recipientRole: "PLATFORM_ADMIN",
        subject: "[URGENTE] Novo pedido GPO Próprio",
        status: "DEAD_LETTER",
        attempts: 5,
        maxAttempts: 5,
        providerUsed: null,
        failoverUsed: true,
        lastErrorCode: "SMTP_TIMEOUT",
        lastErrorMessage: "Timeout",
        nextAttemptAt: "2026-12-28T10:00:00Z",
        sentAt: null,
        createdAt: "2026-12-28T09:00:00Z",
      },
    ],
    recentAttempts: [],
  });
});

describe("PlatformAdminPage", () => {
  it("denies non-PLATFORM_ADMIN users without calling admin endpoints", () => {
    useSessionMock.mockReturnValue({
      loading: false,
      authenticated: true,
      identity: { userId: "u-1", email: "merchant@loja.ao", isPlatformAdmin: false, memberships: [] },
      signOut: vi.fn(),
    });
    render(<PlatformAdminPage />);
    expect(screen.getByText("Sem permissão")).toBeInTheDocument();
    expect(adminApi.listAdminOrganizations).not.toHaveBeenCalled();
    expect(adminApi.listAdminPlans).not.toHaveBeenCalled();
  });

  it("PLATFORM_ADMIN activates a PENDING organization subscription", async () => {
    adminApi.transitionAdminSubscription.mockResolvedValue({ id: "sub-1", status: "ACTIVE" });
    render(<PlatformAdminPage />);
    expect(await screen.findByText("Padaria Nova")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Gerir subscrição" }));

    const dialog = screen.getByRole("dialog", { name: "Subscrição: Padaria Nova" });
    await userEvent.type(within(dialog).getByLabelText("Motivo para auditoria (opcional)"), "Validado localmente");
    await userEvent.click(within(dialog).getByRole("button", { name: "Aplicar transição" }));

    await waitFor(() =>
      expect(adminApi.transitionAdminSubscription).toHaveBeenCalledWith("org-1", {
        toStatus: "ACTIVE",
        planKey: "LOCAL_CATALOGO",
        periodDays: 30,
        reason: "Validado localmente",
      }),
    );
  });

  it("PLATFORM_ADMIN suspends an active organization after confirmation", async () => {
    adminApi.updateAdminOrganizationStatus.mockResolvedValue({ id: "org-1", status: "SUSPENDED" });
    render(<PlatformAdminPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Suspender" }));

    const dialog = screen.getByRole("dialog", { name: "Suspender organização?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Suspender" }));
    await waitFor(() => expect(adminApi.updateAdminOrganizationStatus).toHaveBeenCalledWith("org-1", { status: "SUSPENDED" }));
  });

  it("PLATFORM_ADMIN creates a new plan with module dependency auto-selection", async () => {
    adminApi.createAdminPlan.mockResolvedValue({ ...PLAN, id: "plan-2", key: "SERVICOS_PRO", name: "Serviços Pro" });
    render(<PlatformAdminPage />);
    await screen.findByText("Padaria Nova");

    await userEvent.click(screen.getByRole("button", { name: "+ Novo pacote" }));
    const dialog = screen.getByRole("dialog", { name: "Novo pacote" });
    await userEvent.type(within(dialog).getByLabelText("Chave única (KEY)"), "SERVICOS_PRO");
    await userEvent.type(within(dialog).getByLabelText("Nome comercial"), "Serviços Pro");

    // Checking services.enabled must automatically enable customers.enabled (dependency).
    await userEvent.click(within(dialog).getByLabelText(/services\.enabled/));
    expect(within(dialog).getByLabelText(/customers\.enabled/)).toBeChecked();

    await userEvent.click(within(dialog).getByRole("button", { name: "Criar pacote" }));
    await waitFor(() =>
      expect(adminApi.createAdminPlan).toHaveBeenCalledWith(
        expect.objectContaining({
          key: "SERVICOS_PRO",
          name: "Serviços Pro",
          isPublic: true,
          entitlements: expect.arrayContaining([
            { key: "customers.enabled", valueType: "BOOLEAN", value: true },
            { key: "services.enabled", valueType: "BOOLEAN", value: true },
          ]),
        }),
      ),
    );
  });

  it("PLATFORM_ADMIN inspects and edits EMIS GPO add-on tiers in the GPO tab", async () => {
    adminApi.updateAdminGpoPlan.mockResolvedValue({
      id: "gpo-1",
      key: "GPO_FREE",
      name: "GPO Grátis (18%)",
      description: "Sem mensalidade fixa.",
      monthlyPriceMinor: 0,
      monthlyPriceFormatted: "0.00",
      currency: "AOA",
      billingPeriodDays: null,
      commissionRateBps: 1800,
      commissionPercent: 18,
      status: "ACTIVE",
      position: 1,
    });

    render(<PlatformAdminPage />);
    await screen.findByText("Padaria Nova");

    await userEvent.click(screen.getByRole("tab", { name: /Pagamentos EMIS GPO/ }));
    expect(await screen.findByText("GPO Grátis (20%)")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Editar" }));

    const dialog = screen.getByRole("dialog", { name: "Editar escalão GPO: GPO Grátis (20%)" });
    const commInput = within(dialog).getByLabelText("Taxa por venda (%)");
    await userEvent.clear(commInput);
    await userEvent.type(commInput, "18");
    await userEvent.click(within(dialog).getByRole("button", { name: "Guardar alterações" }));

    await waitFor(() =>
      expect(adminApi.updateAdminGpoPlan).toHaveBeenCalledWith(
        "gpo-1",
        expect.objectContaining({ commissionRateBps: 1800, monthlyPriceMinor: 0, status: "ACTIVE" }),
      ),
    );
  });

  it("PLATFORM_ADMIN monitors Brevo quota, sends a platform test email, and retries a failed notification", async () => {
    notificationsApi.sendAdminPlatformTestEmail.mockResolvedValue({
      messageId: "msg-test-1",
      status: "SENT",
      providerUsed: "BREVO",
      failoverUsed: false,
    });
    notificationsApi.retryAdminNotificationMessage.mockResolvedValue({
      messageId: "msg-dead-1",
      status: "SENT",
      providerUsed: "PLATFORM_SMTP",
      failoverUsed: true,
    });

    render(<PlatformAdminPage />);
    await screen.findByText("Padaria Nova");

    await userEvent.click(screen.getByRole("tab", { name: /Notificações/ }));
    expect(await screen.findByText("240 / 300")).toBeInTheDocument();
    expect(screen.getByText(/SLA 15d GPO Próprio/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Enviar email de teste" }));
    await waitFor(() =>
      expect(notificationsApi.sendAdminPlatformTestEmail).toHaveBeenCalledWith("napista.ao@gmail.com"),
    );

    await userEvent.click(screen.getByRole("button", { name: "Reenviar agora" }));
    await waitFor(() => expect(notificationsApi.retryAdminNotificationMessage).toHaveBeenCalledWith("msg-dead-1"));
  });
});
