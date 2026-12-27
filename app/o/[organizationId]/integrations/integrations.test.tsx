import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CredentialsPage from "./credentials/page";
import WebhooksPage from "./webhooks/page";
import EnvironmentsPage from "./environments/page";
import ApiDocsPage from "./docs/page";
import IntegrationsPage from "./page";
import { ApiError } from "../../../../lib/api/errors";

/** Standalone Na Pista Integration Center — API overview, local `npk_` credentials, scopes, environments, webhooks status, documentation. */
vi.mock("next/navigation", () => ({ useParams: () => ({ organizationId: "org-a" }) }));

const platform = vi.hoisted(() => ({
  NA_PISTA_APPLICATION: "NA_PISTA",
  listApiKeys: vi.fn(),
  createApiKey: vi.fn(),
  revokeApiKey: vi.fn(),
  listApplicationScopes: vi.fn(),
  getApiRequestUsage: vi.fn(),
}));
vi.mock("../../../../lib/api/platform", () => platform);
vi.mock("../../../../lib/api/organizationSettings", () => ({ getOrganizationSettings: vi.fn().mockResolvedValue({ organizationId: "org-a", timezone: "Africa/Luanda", createdAt: "", updatedAt: "" }) }));

const { useSessionMock } = vi.hoisted(() => ({ useSessionMock: vi.fn() }));
vi.mock("../../../../lib/session/SessionContext", () => ({ useSession: useSessionMock }));

function asRole(roleKey: string) {
  useSessionMock.mockReturnValue({ identity: { userId: "u-1", memberships: [{ organizationId: "org-a", roleKey, status: "active" }] }, refreshIdentity: vi.fn() });
}

const key = (overrides = {}) => ({
  id: "0f6c2a1e-1111-4111-8111-111111111111",
  organizationId: "org-a",
  name: "Loja Online",
  status: "ACTIVE",
  createdAt: "2026-09-20T10:00:00.000Z",
  updatedAt: "2026-09-20T10:00:00.000Z",
  expiresAt: null,
  revokedAt: null,
  scopes: ["catalog.read"],
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  asRole("OWNER");
  platform.listApiKeys.mockResolvedValue([key()]);
  platform.listApplicationScopes.mockResolvedValue({
    application: { key: "NA_PISTA", name: "Na Pista" },
    scopes: [
      { key: "catalog.read", description: "Read catalog data." },
      { key: "catalog.write", description: "Create/update catalog data." },
      { key: "order.create", description: "Create orders." },
    ],
  });
  platform.getApiRequestUsage.mockResolvedValue({ meterKey: "api_requests", quantity: 1234 });
});

describe("Credentials", () => {
  it("lists standalone npk_ credentials with name, status and scopes", async () => {
    render(<CredentialsPage />);
    expect(await screen.findByText("Loja Online")).toBeInTheDocument();
    expect(screen.getByText("npk_0f6c2a1e…")).toBeInTheDocument();
    expect(screen.getByText("Activa")).toBeInTheDocument();
    expect(screen.getByText(/hash SHA-256/)).toBeInTheDocument();
  });

  it("OWNER creates a credential with name and scopes: token is shown ONCE and never kept after closing", async () => {
    platform.createApiKey.mockResolvedValue({
      ...key({ id: "44444444-4444-4444-8444-444444444444", name: "Storefront", scopes: ["catalog.read", "catalog.write"] }),
      token: "npk_44444444.super-secret-value",
    });
    render(<CredentialsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Nova credencial" }));
    const dialog = screen.getByRole("dialog", { name: "Nova credencial" });
    await userEvent.type(within(dialog).getByLabelText("Nome da credencial"), "Storefront");
    await userEvent.click(within(dialog).getByLabelText("catalog.write"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Criar credencial" }));
    await waitFor(() => expect(platform.createApiKey).toHaveBeenCalledWith("org-a", { name: "Storefront", scopes: ["catalog.read", "catalog.write"] }));

    const secretDialog = await screen.findByRole("dialog", { name: "Credencial criada" });
    expect(secretDialog).toHaveTextContent("Este segredo só será mostrado uma vez.");
    expect(within(secretDialog).getByTestId("credential-secret")).toHaveTextContent("npk_44444444.super-secret-value");
    expect(within(secretDialog).getByRole("button", { name: "Copiar" })).toBeInTheDocument();

    await userEvent.click(within(secretDialog).getByRole("button", { name: "Já guardei o segredo" }));
    expect(screen.queryByText("npk_44444444.super-secret-value")).not.toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain("super-secret-value");
    expect(await screen.findByText("npk_44444444…")).toBeInTheDocument();
  });

  it("revoking asks for confirmation, then shows the server's state", async () => {
    platform.revokeApiKey.mockResolvedValue(key({ status: "REVOKED", revokedAt: "2026-09-25T10:00:00.000Z" }));
    render(<CredentialsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Revogar" }));
    const dialog = screen.getByRole("dialog", { name: "Revogar credencial?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Revogar" }));
    await waitFor(() => expect(platform.revokeApiKey).toHaveBeenCalledWith("org-a", "0f6c2a1e-1111-4111-8111-111111111111"));
    expect(await screen.findByText("Revogada")).toBeInTheDocument();
  });

  it("ADMIN can read but not create/revoke; MANAGER/STAFF get a permission state and no API call", async () => {
    asRole("ADMIN");
    const { unmount } = render(<CredentialsPage />);
    expect(await screen.findByText("npk_0f6c2a1e…")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Nova credencial" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Revogar" })).not.toBeInTheDocument();
    unmount();

    platform.listApiKeys.mockClear();
    asRole("MANAGER");
    render(<CredentialsPage />);
    expect(screen.getByText("Sem permissão")).toBeInTheDocument();
    expect(platform.listApiKeys).not.toHaveBeenCalled();
  });

  it("scopes come from Na Pista and are explained by what they unlock", async () => {
    render(<CredentialsPage />);
    expect(await screen.findByText("Catálogo e operação")).toBeInTheDocument();
    expect(screen.getAllByText(/endpoints da Na Pista API/).length).toBeGreaterThan(0);
  });

  it("API error is explained with its reference", async () => {
    platform.listApiKeys.mockRejectedValue(new ApiError(403, "FORBIDDEN", "Insufficient permissions", "req-9"));
    render(<CredentialsPage />);
    expect(await screen.findByText("Não tens permissão para esta operação.")).toBeInTheDocument();
    expect(screen.getByText("Referência: req-9")).toBeInTheDocument();
  });
});

describe("Webhooks (standalone honest status)", () => {
  it("shows honest ADR-050 status and planned event catalog without calling UL Platform", () => {
    render(<WebhooksPage />);
    expect(screen.getByText("Publicação autónoma de eventos em preparação")).toBeInTheDocument();
    expect(screen.getByText("order.created")).toBeInTheDocument();
    expect(screen.getByText("appointment.created")).toBeInTheDocument();
  });

  it("MANAGER gets a permission state", () => {
    asRole("MANAGER");
    render(<WebhooksPage />);
    expect(screen.getByText("Sem permissão")).toBeInTheDocument();
  });
});

describe("Environments / API overview / Documentation", () => {
  it("shows standalone instance info without calling UL Platform", () => {
    render(<EnvironmentsPage />);
    expect(screen.getByRole("heading", { name: "Ambientes" })).toBeInTheDocument();
    expect(screen.getByText("Instância activa")).toBeInTheDocument();
    expect(screen.getByText(/npk_/)).toBeInTheDocument();
  });

  it("API overview shows organization id, npk_ auth model, modules with scopes and local usage meter", async () => {
    render(<IntegrationsPage />);
    expect(screen.getAllByText("org-a").length).toBeGreaterThan(0);
    expect(screen.getByText(/npk_<id>.<segredo>/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Marcações" })).toHaveAttribute("href", "/o/org-a/integrations/docs#appointments");
    await waitFor(() => expect(platform.getApiRequestUsage).toHaveBeenCalledWith("org-a"));
    await waitFor(() => expect(document.body.textContent).toMatch(/Operações registadas\s*1\s234/));
  });

  it("STAFF does not request usage (no usage.read)", () => {
    asRole("STAFF");
    render(<IntegrationsPage />);
    expect(platform.getApiRequestUsage).not.toHaveBeenCalled();
  });

  it("documentation lists every module and filters endpoints", async () => {
    render(<ApiDocsPage />);
    expect(screen.getByRole("heading", { name: "Marcações" })).toBeInTheDocument();
    expect(screen.getAllByText("/organizations/{organizationId}/appointments/{appointmentId}/no-show").length).toBe(1);
    await userEvent.type(screen.getByRole("searchbox", { name: "Filtrar endpoints" }), "no-show");
    expect(screen.queryByRole("heading", { name: "Produtos" })).not.toBeInTheDocument();
    expect(screen.getByText("Registar falta (a partir da hora de início, sem corpo)")).toBeInTheDocument();
    await userEvent.clear(screen.getByRole("searchbox", { name: "Filtrar endpoints" }));
    await userEvent.type(screen.getByRole("searchbox", { name: "Filtrar endpoints" }), "xyz-nothing");
    expect(screen.getByText(/Nenhum endpoint corresponde/)).toBeInTheDocument();
  });
});
