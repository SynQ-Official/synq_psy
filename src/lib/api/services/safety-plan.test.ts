import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>([["synq_token", "tok"]]);
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined), set: () => undefined, delete: () => undefined }),
}));

import { clinicalApi } from "@/lib/api/services/clinical";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
let calls: { url: string; init: RequestInit }[];
const backend = (res: () => Response | Promise<Response>) => {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { calls.push({ url, init }); return res(); }));
};
beforeEach(() => vi.unstubAllGlobals());

describe("clinicalApi — patient safety-plan instructions (mocked backend)", () => {
  it("GETs the plan of the given patient", async () => {
    const data = { instructions: "Call the duty line.", instructionsUpdatedAt: "2026-12-01T10:00:00.000Z" };
    backend(() => json({ success: true, data }));
    await expect(clinicalApi.getSafetyPlan("p1")).resolves.toEqual(data);
    expect(calls[0].url).toMatch(/\/v1\/psychologist\/patients\/p1\/safety-plan$/);
    expect(calls[0].init.method ?? "GET").toBe("GET");
  });

  it("PUTs the instructions as given", async () => {
    backend(() => json({ success: true, data: { instructions: "Call the duty line.", instructionsUpdatedAt: "2026-12-01T10:00:00.000Z" } }));
    await clinicalApi.updateSafetyPlan("p1", "Call the duty line.");
    expect(calls[0].url).toMatch(/\/v1\/psychologist\/patients\/p1\/safety-plan$/);
    expect(calls[0].init.method).toBe("PUT");
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ instructions: "Call the duty line." });
  });

  it("PUTs an explicit null to clear the plan", async () => {
    backend(() => json({ success: true, data: { instructions: null, instructionsUpdatedAt: "2026-12-01T10:00:00.000Z" } }));
    await clinicalApi.updateSafetyPlan("p1", null);
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ instructions: null });
  });
});
