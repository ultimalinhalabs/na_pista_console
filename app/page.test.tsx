import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "./page";

const { pushMock, replaceMock, refreshIdentity } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  replaceMock: vi.fn(),
  refreshIdentity: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: pushMock, replace: replaceMock }) }));

const api = vi.hoisted(() => ({
  createOrganization: vi.fn(),
  listMyInvitations: vi.fn(),
}));
vi.mock("../lib/api/platform", () => api);

const { useSessionMock } = vi.hoisted(() => ({ useSessionMock: vi.fn() }));
vi.mock("../lib/session/SessionContext", () => ({ useSession: useSessionMock }));

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/");
  api.listMyInvitations.mockResolvedValue([]);
  useSessionMock.mockReturnValue({
    loading: false,
    authenticated: true,
    identity: {
      userId: "u-1",
      email: "merchant@loja.ao",
      isPlatformAdmin: false,
      memberships: [],
    },
    refreshIdentity,
    signOut: vi.fn(),
  });
});

describe("HomePage (Organization Picker & Onboarding)", () => {
  it("creates a new organization with an explicit business model and routes the merchant to plan selection onboarding", async () => {
    api.createOrganization.mockResolvedValue({
      id: "org-new",
      name: "Padaria Central",
      slug: "padaria-central",
      businessModel: "PRODUCTS",
      status: "ACTIVE",
    });

    render(<HomePage />);
    expect(screen.getByText("Ainda não tens nenhuma organização")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Administração" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Criar primeira organização" }));
    const dialog = screen.getByRole("dialog", { name: "Nova organização" });
    await userEvent.type(within(dialog).getByLabelText("Nome da empresa"), "Padaria Central");
    // Submit stays disabled until business modality is explicitly selected
    const submitBtn = within(dialog).getByRole("button", { name: "Criar e escolher plano" });
    expect(submitBtn).toBeDisabled();

    await userEvent.click(within(dialog).getByRole("radio", { name: /Venda de Produtos/i }));
    expect(submitBtn).toBeEnabled();
    await userEvent.click(submitBtn);

    await waitFor(() =>
      expect(api.createOrganization).toHaveBeenCalledWith({ name: "Padaria Central", businessModel: "PRODUCTS" }),
    );
    expect(refreshIdentity).toHaveBeenCalled();
    expect(pushMock).toHaveBeenCalledWith("/o/org-new/settings/plan?onboarding=1");
  });

  it("shows Administration link for PLATFORM_ADMIN and surfaces pending invitations alert", async () => {
    useSessionMock.mockReturnValue({
      loading: false,
      authenticated: true,
      identity: {
        userId: "admin-1",
        email: "admin@napista.ao",
        isPlatformAdmin: true,
        memberships: [{ membershipId: "m-1", organizationId: "org-a", organizationName: "Minha Empresa", roleKey: "OWNER", status: "active" }],
      },
      refreshIdentity,
      signOut: vi.fn(),
    });
    api.listMyInvitations.mockResolvedValue([
      { id: "inv-1", organizationId: "org-b", email: "admin@napista.ao", roleKey: "ADMIN", status: "pending", expiresAt: "2026-12-30T00:00:00Z", createdAt: "" },
    ]);

    render(<HomePage />);
    expect(screen.getByRole("link", { name: "Administração" })).toHaveAttribute("href", "/admin");
    expect(await screen.findByText(/Tens 1 convite pendente/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Minha Empresa/ })).toHaveAttribute("href", "/o/org-a");
  });
});
