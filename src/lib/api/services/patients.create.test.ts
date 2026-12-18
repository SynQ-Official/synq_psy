import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>([["synq_token", "tok"]]);
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined), set: () => undefined, delete: () => undefined }),
}));

import { patientsApi } from "@/lib/api/services/patients";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
let calls: { url: string; init: RequestInit }[];
const backend = (res: () => Response | Promise<Response>) => {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { calls.push({ url, init }); return res(); }));
};
beforeEach(() => vi.unstubAllGlobals());

describe("patientsApi — create patient / invitation (mocked backend)", () => {
  it("POSTs the exact DTO to /psychologist/patients and unwraps the envelope", async () => {
    const data = { patient: { id: "p1", patientNumber: 7, nickname: "Sam", email: "a@b.co" }, assignmentId: "a1", stage: "AWAITING_PATIENT", track: null, activation: { method: "TEMPORARY_PASSWORD_EMAIL", delivered: true, expiresAt: "2026-12-01T00:00:00Z" } };
    backend(() => json({ success: true, data }, 201));
    await expect(patientsApi.createPatient({ email: "a@b.co", birthDate: "1990-04-12" })).resolves.toEqual(data);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toMatch(/\/v1\/psychologist\/patients$/);
    expect(calls[0].init.method).toBe("POST");
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ email: "a@b.co", birthDate: "1990-04-12" });
  });

  it("POSTs an invitation to /psychologist/invitations", async () => {
    backend(() => json({ success: true, data: { invitationId: "i1", email: "a@b.co", expiresAt: "x", delivered: false } }, 201));
    const res = await patientsApi.createInvitation({ email: "a@b.co", language: "AR", track: "ADHD" });
    expect(res.delivered).toBe(false);
    expect(calls[0].url).toMatch(/\/v1\/psychologist\/invitations$/);
  });

  it.each([[403, "FORBIDDEN"], [409, "ACCOUNT_EXISTS"], [422, "X"], [429, "THROTTLED"], [500, "E"]])("%s is surfaced and the POST is never replayed", async (status, code) => {
    backend(() => json({ message: "nope", code }, status));
    await expect(patientsApi.createPatient({ email: "a@b.co", birthDate: "1990-04-12" })).rejects.toMatchObject({ status, code });
    expect(calls).toHaveLength(1);
  });

  it("a network failure becomes NETWORK_ERROR and is not retried", async () => {
    backend(() => { throw new TypeError("fetch failed"); });
    await expect(patientsApi.createPatient({ email: "a@b.co", birthDate: "1990-04-12" })).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    expect(calls).toHaveLength(1);
  });
});
