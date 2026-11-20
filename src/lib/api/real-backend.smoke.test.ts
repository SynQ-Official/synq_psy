import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";

/**
 * Opt-in smoke test of the real `apiClient` against a running backend (`SYNQ_SMOKE=1 npm test`, API on NEXT_PUBLIC_API_URL
 * or http://localhost:5000). It sends NO credentials and touches no patient data: it only checks the error contracts the
 * client relies on (401 + refresh, 400 validation array).
 */
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));

import { apiClient } from "@/lib/api/api-client";

const fail = (run: () => Promise<unknown>) => run().then(() => null, (e: unknown) => e as ApiError);

describe.skipIf(!process.env.SYNQ_SMOKE)("apiClient against the real backend (no credentials)", () => {
  beforeEach(() => jar.clear());

  it("401 with no session: refresh is not attempted, the session-expired error is surfaced", async () => {
    const error = await fail(() => apiClient("/v1/psychologist/me"));
    expect(error).toMatchObject({ status: 401, code: "UNAUTHORIZED" });
  });

  it("401 with a refresh token the backend does not know: one refresh, then session-expired", async () => {
    jar.set("vitamind_token", "stale");
    jar.set("psychologist_refresh_token", "unknown-refresh-token");
    const error = await fail(() => apiClient("/v1/psychologist/patients"));
    expect(error).toMatchObject({ status: 401, code: "UNAUTHORIZED" });
    expect(jar.get("vitamind_token")).toBe("stale");
  });

  it("400 validation: the backend's message array is joined into one readable message", async () => {
    const error = await fail(() => apiClient("/v1/auth/psychologist/login", { method: "POST", body: JSON.stringify({ email: "nope" }) }));
    expect(error).toMatchObject({ status: 400 });
    expect(error?.message).toContain("email must be an email");
  });
});
