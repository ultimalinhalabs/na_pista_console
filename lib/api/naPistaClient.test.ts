import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, SESSION_EXPIRED_EVENT } from "./errors";
import { callNaPista } from "./naPistaClient";

const authMock = vi.hoisted(() => ({
  getSession: vi.fn(),
  refreshSession: vi.fn(),
}));

vi.mock("../supabase/client", () => ({
  getSupabaseClient: () => ({ auth: authMock }),
}));

const originalFetch = globalThis.fetch;

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("naPistaClient automatic session refresh", () => {
  it("silently refreshes an expired access token on 401 and succeeds on retry", async () => {
    const expiredEvents = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, expiredEvents);

    authMock.getSession.mockResolvedValue({
      data: { session: { access_token: "stale-jwt", expires_at: Math.floor(Date.now() / 1000) + 300 } },
    });
    authMock.refreshSession.mockResolvedValue({
      data: { session: { access_token: "fresh-jwt" } },
      error: null,
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: "UNAUTHORIZED", message: "Invalid or expired session" } }), {
          status: 401,
          headers: { "content-type": "application/json", "x-request-id": "req-stale" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { status: "SENT", providerUsed: "BREVO" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await callNaPista<{ status: string; providerUsed: string }>("POST", "/admin/notifications/test", {
      toEmail: "napista.ao@gmail.com",
    });

    expect(result).toEqual({ status: "SENT", providerUsed: "BREVO" });
    expect(authMock.refreshSession).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((fetchMock.mock.calls[1]![1] as RequestInit).headers).toMatchObject({
      authorization: "Bearer fresh-jwt",
    });
    expect(expiredEvents).not.toHaveBeenCalled();

    window.removeEventListener(SESSION_EXPIRED_EVENT, expiredEvents);
  });

  it("proactively refreshes when the cached session expires within 60 seconds", async () => {
    authMock.getSession.mockResolvedValue({
      data: { session: { access_token: "almost-expired", expires_at: Math.floor(Date.now() / 1000) + 20 } },
    });
    authMock.refreshSession.mockResolvedValue({
      data: { session: { access_token: "renewed-jwt" } },
      error: null,
    });

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { ok: true } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await callNaPista("GET", "/admin/notifications/overview");

    expect(authMock.refreshSession).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls[0]![1] as RequestInit).headers).toMatchObject({
      authorization: "Bearer renewed-jwt",
    });
  });

  it("notifies SESSION_EXPIRED_EVENT and throws ApiError(401) when refresh also fails", async () => {
    const expiredEvents = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, expiredEvents);

    authMock.getSession.mockResolvedValue({
      data: { session: { access_token: "stale-jwt", expires_at: Math.floor(Date.now() / 1000) + 300 } },
    });
    authMock.refreshSession.mockResolvedValue({
      data: { session: null },
      error: { message: "Invalid Refresh Token" },
    });

    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "UNAUTHORIZED", message: "Invalid or expired session" } }), {
        status: 401,
        headers: { "content-type": "application/json", "x-request-id": "req-dead" },
      }),
    ) as typeof fetch;

    await expect(callNaPista("POST", "/admin/notifications/test", { toEmail: "napista.ao@gmail.com" })).rejects.toThrow(
      ApiError,
    );
    expect(expiredEvents).toHaveBeenCalledTimes(1);

    window.removeEventListener(SESSION_EXPIRED_EVENT, expiredEvents);
  });
});
