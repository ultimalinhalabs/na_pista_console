import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../../../../components/ui/Toast";
import type { OrganizationNotificationSettings } from "../../../../../lib/api/notifications";
import OrganizationNotificationsPage from "./page";

vi.mock("next/navigation", () => ({
  useParams: () => ({ organizationId: "org-1" }),
}));

const { useSessionMock } = vi.hoisted(() => ({ useSessionMock: vi.fn() }));
vi.mock("../../../../../lib/session/SessionContext", () => ({ useSession: useSessionMock }));

const notifApi = vi.hoisted(() => ({
  getOrganizationNotificationSettings: vi.fn(),
  updateOrganizationNotificationSettings: vi.fn(),
  testOrganizationNotificationTransport: vi.fn(),
  listOrganizationNotifications: vi.fn(),
}));
vi.mock("../../../../../lib/api/notifications", async () => {
  const actual = await vi.importActual<typeof import("../../../../../lib/api/notifications")>(
    "../../../../../lib/api/notifications",
  );
  return {
    ...actual,
    ...notifApi,
  };
});

const BASE_SETTINGS: OrganizationNotificationSettings = {
  organizationId: "org-1",
  transportMode: "PLATFORM_DEFAULT",
  customSmtpEntitled: false,
  fromName: "Coky Licious",
  fromEmail: null,
  replyToEmail: "loja@cokylicious.ao",
  alertRecipients: ["gerencia@cokylicious.ao"],
  smtpHost: null,
  smtpPort: 587,
  smtpSecure: false,
  smtpUser: null,
  smtpPasswordConfigured: false,
  fallbackToPlatform: true,
  enabledEvents: {
    order_paid_merchant: true,
    order_paid_customer: true,
    order_submitted_merchant: true,
    order_submitted_customer: true,
    order_confirmed_customer: true,
    order_completed_customer: true,
    order_canceled_customer: true,
    order_payment_failed_customer: true,
    appointment_lifecycle_customer: true,
    inventory_zero_stock_merchant: true,
  },
  lastVerifiedAt: null,
  lastError: null,
  sharedDailyLimit: 50,
  sharedUsedToday: 4,
  updatedAt: "2026-06-01T10:00:00Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  useSessionMock.mockReturnValue({
    identity: {
      userId: "u-1",
      email: "owner@cokylicious.ao",
      isPlatformAdmin: false,
      memberships: [{ organizationId: "org-1", roleKey: "OWNER" }],
    },
  });
  notifApi.getOrganizationNotificationSettings.mockResolvedValue(BASE_SETTINGS);
  notifApi.listOrganizationNotifications.mockResolvedValue([]);
});

describe("OrganizationNotificationsPage", () => {
  it("denies STAFF role without calling API", () => {
    useSessionMock.mockReturnValue({
      identity: {
        userId: "u-2",
        email: "staff@cokylicious.ao",
        isPlatformAdmin: false,
        memberships: [{ organizationId: "org-1", roleKey: "STAFF" }],
      },
    });
    render(
      <ToastProvider>
        <OrganizationNotificationsPage />
      </ToastProvider>,
    );
    expect(screen.getByText("Sem permissão")).toBeInTheDocument();
    expect(notifApi.getOrganizationNotificationSettings).not.toHaveBeenCalled();
  });

  it("locks custom SMTP with Enterprise upgrade notice for non-Enterprise organizations", async () => {
    render(
      <ToastProvider>
        <OrganizationNotificationsPage />
      </ToastProvider>,
    );
    expect(await screen.findByText("4 / 50")).toBeInTheDocument();
    const customRadio = screen.getByRole("radio", { name: /Servidor SMTP Próprio/i });
    expect(customRadio).toBeDisabled();
    expect(screen.getByText(/Servidor SMTP próprio é exclusivo do plano Enterprise/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /faça upgrade para o plano Enterprise/i })).toHaveAttribute(
      "href",
      "/o/org-1/settings/plan",
    );
  });

  it("allows Enterprise merchants to configure custom SMTP and run diagnostic test email", async () => {
    const entSettings: OrganizationNotificationSettings = {
      ...BASE_SETTINGS,
      customSmtpEntitled: true,
    };
    notifApi.getOrganizationNotificationSettings.mockResolvedValue(entSettings);
    notifApi.updateOrganizationNotificationSettings.mockResolvedValue({
      ...entSettings,
      transportMode: "MERCHANT_SMTP",
      smtpHost: "smtp.cokylicious.ao",
      smtpUser: "encomendas@cokylicious.ao",
      smtpPasswordConfigured: true,
    });
    notifApi.testOrganizationNotificationTransport.mockResolvedValue({
      messageId: "msg-1",
      status: "SENT",
      providerUsed: "MERCHANT_SMTP",
      failoverUsed: false,
    });

    render(
      <ToastProvider>
        <OrganizationNotificationsPage />
      </ToastProvider>,
    );

    const customRadio = await screen.findByRole("radio", { name: /Servidor SMTP Próprio/i });
    expect(customRadio).toBeEnabled();
    await userEvent.click(customRadio);

    await userEvent.type(screen.getByLabelText(/Servidor SMTP \(Host\)/i), "smtp.cokylicious.ao");
    await userEvent.type(screen.getByLabelText(/Utilizador SMTP/i), "encomendas@cokylicious.ao");
    await userEvent.type(screen.getByLabelText(/Palavra-passe SMTP/i), "app-secret-123");
    await userEvent.click(screen.getByRole("button", { name: "Guardar configurações" }));

    await waitFor(() =>
      expect(notifApi.updateOrganizationNotificationSettings).toHaveBeenCalledWith(
        "org-1",
        expect.objectContaining({
          transportMode: "MERCHANT_SMTP",
          smtpHost: "smtp.cokylicious.ao",
          smtpUser: "encomendas@cokylicious.ao",
          smtpPass: "app-secret-123",
          fallbackToPlatform: true,
        }),
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: "Testar ligação e enviar email" }));
    await waitFor(() =>
      expect(notifApi.testOrganizationNotificationTransport).toHaveBeenCalledWith("org-1", "owner@cokylicious.ao"),
    );
    expect(await screen.findByText(/Entregue via SMTP Próprio/i)).toBeInTheDocument();
  }, 15_000);
});
