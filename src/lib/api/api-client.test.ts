import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));

import { apiClient, apiTextClient } from "@/lib/api/api-client";

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;
function mockBackend(handler: Handler) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return handler(url, init);
  }));
  return calls;
}
const authOf = (init: RequestInit) => new Headers(init.headers).get("Authorization");
const isRefresh = (url: string) => url.endsWith("/v1/auth/psychologist/refresh");

let tokenSeq = 0;
beforeEach(() => {
  vi.unstubAllGlobals();
  jar.clear();
  // the refresh de-duplication is keyed by refresh token: a fresh one per test keeps tests independent
  jar.set("synq_token", "access-old");
  jar.set("psychologist_refresh_token", `refresh-${++tokenSeq}`);
});

describe("apiClient — responses", () => {
  it("sends the bearer token and unwraps the { success, data } envelope", async () => {
    const calls = mockBackend(() => json({ success: true, data: { id: "p1" }, timestamp: "now" }));
    await expect(apiClient("/v1/psychologist/me")).resolves.toEqual({ id: "p1" });
    expect(authOf(calls[0].init)).toBe("Bearer access-old");
  });

  it("returns a bare JSON body as is", async () => {
    mockBackend(() => json({ unread: 3 }));
    await expect(apiClient("/v1/psychologist/notifications/unread-count")).resolves.toEqual({ unread: 3 });
  });

  it("resolves to undefined on a 204 instead of failing", async () => {
    mockBackend(() => new Response(null, { status: 204 }));
    await expect(apiClient<void>("/v1/psychologist/anything", { method: "DELETE" })).resolves.toBeUndefined();
  });

  it("resolves to undefined on a 200 with an empty body", async () => {
    mockBackend(() => new Response("", { status: 200 }));
    await expect(apiClient<void>("/v1/psychologist/anything", { method: "POST" })).resolves.toBeUndefined();
  });

  it("rejects a non-JSON success body rather than passing HTML to the UI", async () => {
    mockBackend(() => new Response("<html>gateway</html>", { status: 200, headers: { "content-type": "text/html" } }));
    await expect(apiClient("/v1/psychologist/me")).rejects.toMatchObject({ code: "UNEXPECTED_RESPONSE" });
  });

  it("treats { success: false } on a 200 as a failure, never as success", async () => {
    mockBackend(() => json({ success: false, message: "nope" }));
    await expect(apiClient("/v1/psychologist/me")).rejects.toThrow("nope");
  });

  it("only sets a JSON content type when there is a body", async () => {
    const calls = mockBackend(() => json({ ok: true }));
    await apiClient("/v1/psychologist/me");
    await apiClient("/v1/psychologist/me", { method: "PATCH", body: "{}" });
    expect(new Headers(calls[0].init.headers).get("Content-Type")).toBeNull();
    expect(new Headers(calls[1].init.headers).get("Content-Type")).toBe("application/json");
  });
});

describe("apiClient — errors are surfaced and never retried", () => {
  it.each([
    [403, { message: "Only a psychiatrist can do this", code: "FORBIDDEN_ROLE" }],
    [404, { message: "Patient not found" }],
    [409, { message: "Sessions are scheduled during this absence", code: "AFFECTS_SESSIONS" }],
    [422, { message: ["title must be shorter", "content should not be empty"] }],
    [429, { message: "Too many requests" }],
    [500, { message: "Internal error" }],
  ])("status %i: one call, backend message and code preserved", async (status, body) => {
    const calls = mockBackend(() => json(body, status));
    const error = (await apiClient("/v1/psychologist/patients/p1/notes", { method: "POST", body: "{}" }).catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(status);
    expect(error.message).toBe(Array.isArray(body.message) ? body.message.join(", ") : body.message);
    expect(error.code).toBe((body as { code?: string }).code);
    expect(calls).toHaveLength(1);
  });

  it("does not replay a mutation after a network failure", async () => {
    const calls = mockBackend(() => {
      throw new TypeError("fetch failed");
    });
    await expect(apiClient("/v1/psychologist/sessions", { method: "POST", body: "{}" })).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    expect(calls).toHaveLength(1);
  });

  it("falls back to a status message when the error body is not JSON", async () => {
    mockBackend(() => new Response("Bad gateway", { status: 502, headers: { "content-type": "text/plain" } }));
    await expect(apiClient("/v1/psychologist/me")).rejects.toMatchObject({ status: 502, message: "Request failed with status 502" });
  });
});

describe("apiClient — session refresh", () => {
  it("refreshes once on a 401, replays the call once with the new token and stores the rotated pair", async () => {
    const calls = mockBackend((url, init) => {
      if (isRefresh(url)) return json({ data: { access_token: "access-new" } }, 200, { "set-cookie": "psychologist_refresh_token=refresh-rotated; Path=/; HttpOnly" });
      return authOf(init) === "Bearer access-new" ? json({ id: "p1" }) : json({ message: "expired" }, 401);
    });
    await expect(apiClient("/v1/psychologist/me", { method: "PATCH", body: "{}" })).resolves.toEqual({ id: "p1" });
    expect(calls.map((c) => (isRefresh(c.url) ? "refresh" : "call"))).toEqual(["call", "refresh", "call"]);
    expect(jar.get("synq_token")).toBe("access-new");
    expect(jar.get("psychologist_refresh_token")).toBe("refresh-rotated");
  });

  it("ignores the legacy vitamind_token cookie: it is never a session source", async () => {
    jar.delete("synq_token");
    jar.delete("psychologist_refresh_token");
    jar.set("vitamind_token", "access-legacy");
    const calls = mockBackend(() => json({ message: "unauthorized" }, 401));
    await expect(apiClient("/v1/psychologist/me")).rejects.toBeInstanceOf(ApiError);
    expect(authOf(calls[0].init)).toBeNull();
  });

  it("drops the legacy cookie when a refresh writes the new one", async () => {
    jar.delete("synq_token");
    jar.set("vitamind_token", "access-legacy");
    mockBackend((url, init) => {
      if (isRefresh(url)) return json({ data: { access_token: "access-new" } });
      return authOf(init) === "Bearer access-new" ? json({ id: "p1" }) : json({ message: "expired" }, 401);
    });
    await expect(apiClient("/v1/psychologist/me")).resolves.toEqual({ id: "p1" });
    expect(jar.get("synq_token")).toBe("access-new");
    expect(jar.has("vitamind_token")).toBe(false);
  });

  it("gives up after ONE replay: a second 401 is an error, not a loop", async () => {
    const calls = mockBackend((url) => (isRefresh(url) ? json({ data: { access_token: "access-new" } }) : json({ message: "still no" }, 401)));
    await expect(apiClient("/v1/psychologist/me")).rejects.toMatchObject({ status: 401 });
    expect(calls.filter((c) => !isRefresh(c.url))).toHaveLength(2);
    expect(calls.filter((c) => isRefresh(c.url))).toHaveLength(1);
  });

  it("does not replay when the refresh is refused: the session is over", async () => {
    const calls = mockBackend((url) => (isRefresh(url) ? json({ message: "revoked" }, 401) : json({ message: "expired" }, 401)));
    await expect(apiClient("/v1/psychologist/me", { method: "POST", body: "{}" })).rejects.toMatchObject({ status: 401, code: "UNAUTHORIZED" });
    expect(calls.filter((c) => !isRefresh(c.url))).toHaveLength(1);
  });

  it("does not try to refresh when there is no refresh token", async () => {
    jar.delete("psychologist_refresh_token");
    const calls = mockBackend(() => json({ message: "expired" }, 401));
    await expect(apiClient("/v1/psychologist/me")).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(calls).toHaveLength(1);
  });

  it("shares ONE refresh between concurrent requests (the backend treats a reused rotated token as theft)", async () => {
    let refreshes = 0;
    const calls = mockBackend(async (url, init) => {
      if (isRefresh(url)) {
        refreshes += 1;
        await new Promise((r) => setTimeout(r, 20));
        return json({ data: { access_token: "access-new" } });
      }
      return authOf(init) === "Bearer access-new" ? json({ ok: true }) : json({ message: "expired" }, 401);
    });
    const results = await Promise.all([apiClient("/v1/a"), apiClient("/v1/b"), apiClient("/v1/c")]);
    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(refreshes).toBe(1);
    expect(calls.filter((c) => !isRefresh(c.url))).toHaveLength(6);
  });

  it("does not refresh on a 403: that is an authorisation answer, not an expired session", async () => {
    const calls = mockBackend(() => json({ message: "Forbidden" }, 403));
    await expect(apiClient("/v1/psychologist/patients/p1/diagnosis")).rejects.toMatchObject({ status: 403 });
    expect(calls).toHaveLength(1);
  });
});

describe("apiTextClient — text answers", () => {
  it("returns the HTML body as text, with the bearer token", async () => {
    const calls = mockBackend(() => new Response("<!DOCTYPE html><p>ok</p>", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }));
    await expect(apiTextClient("/v1/psychologist/weekly-reports/r1/export")).resolves.toBe("<!DOCTYPE html><p>ok</p>");
    expect(authOf(calls[0].init)).toBe("Bearer access-old");
  });

  it("refreshes once on a 401 and replays the download", async () => {
    const calls = mockBackend((url, init) => {
      if (isRefresh(url)) return json({ data: { access_token: "access-new" } });
      return authOf(init) === "Bearer access-new" ? new Response("<!DOCTYPE html>", { status: 200 }) : json({ message: "expired" }, 401);
    });
    await expect(apiTextClient("/v1/psychologist/weekly-reports/r1/export")).resolves.toBe("<!DOCTYPE html>");
    expect(calls.map((c) => (isRefresh(c.url) ? "refresh" : "call"))).toEqual(["call", "refresh", "call"]);
  });

  it("turns a JSON error into an ApiError with the server message", async () => {
    mockBackend(() => json({ message: "Weekly report not found", statusCode: 404 }, 404));
    await expect(apiTextClient("/v1/psychologist/weekly-reports/r1/export")).rejects.toMatchObject({ status: 404, message: "Weekly report not found" });
  });
});
