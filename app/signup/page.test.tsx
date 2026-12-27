import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SignUpPage from "./page";

const { replaceMock, pushMock, signUpMock, refreshIdentity } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  pushMock: vi.fn(),
  signUpMock: vi.fn(),
  refreshIdentity: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: replaceMock, push: pushMock }) }));
vi.mock("../../lib/supabase/client", () => ({ getSupabaseClient: () => ({ auth: { signUp: signUpMock } }) }));
vi.mock("../../lib/session/SessionContext", () => ({
  useSession: () => ({ loading: false, authenticated: false, refreshIdentity }),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("SignUpPage", () => {
  it("shows email confirmation instructions when session is not immediately issued", async () => {
    signUpMock.mockResolvedValue({ data: { session: null }, error: null });
    render(<SignUpPage />);
    await userEvent.type(screen.getByLabelText("Nome completo (opcional)"), "Maria Santos");
    await userEvent.type(screen.getByLabelText("Email"), "maria@loja.ao");
    await userEvent.type(screen.getByLabelText("Palavra-passe"), "segredo123");
    await userEvent.type(screen.getByLabelText("Confirmar palavra-passe"), "segredo123");
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));

    expect(await screen.findByText("Verifica o teu email")).toBeInTheDocument();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("redirects immediately to create organization when session is returned", async () => {
    signUpMock.mockResolvedValue({ data: { session: { access_token: "tok" } }, error: null });
    render(<SignUpPage />);
    await userEvent.type(screen.getByLabelText("Email"), "joao@loja.ao");
    await userEvent.type(screen.getByLabelText("Palavra-passe"), "segredo123");
    await userEvent.type(screen.getByLabelText("Confirmar palavra-passe"), "segredo123");
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));

    await waitFor(() => expect(refreshIdentity).toHaveBeenCalled());
    expect(pushMock).toHaveBeenCalledWith("/?new=1");
  });

  it("validates mismatched passwords before calling Supabase", async () => {
    render(<SignUpPage />);
    await userEvent.type(screen.getByLabelText("Email"), "joao@loja.ao");
    await userEvent.type(screen.getByLabelText("Palavra-passe"), "segredo123");
    await userEvent.type(screen.getByLabelText("Confirmar palavra-passe"), "diferente123");
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("As palavras-passe não coincidem.");
    expect(signUpMock).not.toHaveBeenCalled();
  });
});
