import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import InvitationsPage from "./page";
import type { OrganizationInvitation } from "../../lib/api/platform";

const { pushMock, replaceMock, refreshIdentity } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  replaceMock: vi.fn(),
  refreshIdentity: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: pushMock, replace: replaceMock }) }));

const api = vi.hoisted(() => ({
  listMyInvitations: vi.fn(),
  acceptMyInvitation: vi.fn(),
  declineMyInvitation: vi.fn(),
}));
vi.mock("../../lib/api/platform", () => api);

vi.mock("../../lib/session/SessionContext", () => ({
  useSession: () => ({
    loading: false,
    authenticated: true,
    identity: { userId: "u-2", email: "ana@loja.ao", memberships: [] },
    refreshIdentity,
    signOut: vi.fn(),
  }),
}));

const pendingInv: OrganizationInvitation = {
  id: "inv-1",
  organizationId: "org-9",
  organizationName: "Padaria Central",
  email: "ana@loja.ao",
  roleKey: "MANAGER",
  status: "pending",
  invitedByUserId: "u-1",
  expiresAt: "2026-12-30T00:00:00Z",
  respondedAt: null,
  revokedAt: null,
  createdAt: "2026-12-23T00:00:00Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  api.listMyInvitations.mockResolvedValue([pendingInv]);
});

describe("InvitationsPage", () => {
  it("accepts a pending invitation directly inside Na Pista and opens the organization", async () => {
    api.acceptMyInvitation.mockResolvedValue({ ...pendingInv, status: "accepted" });
    render(<InvitationsPage />);
    expect(await screen.findByText("Padaria Central")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Aceitar" }));
    await waitFor(() => expect(api.acceptMyInvitation).toHaveBeenCalledWith("inv-1"));
    expect(refreshIdentity).toHaveBeenCalled();
    expect(pushMock).toHaveBeenCalledWith("/o/org-9");
  });

  it("declines a pending invitation and removes it from pending list", async () => {
    api.declineMyInvitation.mockResolvedValue({ ...pendingInv, status: "declined" });
    render(<InvitationsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Recusar" }));
    await waitFor(() => expect(api.declineMyInvitation).toHaveBeenCalledWith("inv-1"));
    expect(await screen.findByText("Sem convites pendentes")).toBeInTheDocument();
  });
});
