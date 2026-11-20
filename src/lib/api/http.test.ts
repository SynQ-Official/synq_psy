import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { fetchWithTimeout } from "@/lib/api/http";

afterEach(() => vi.unstubAllGlobals());

/** A fetch that never answers on its own and rejects like the platform does when its signal aborts. */
function hangingFetch() {
  return vi.fn((_url: string, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason ?? new DOMException("Aborted", "AbortError")));
    }),
  );
}

describe("fetchWithTimeout", () => {
  it("turns a timeout into a TIMEOUT ApiError", async () => {
    vi.stubGlobal("fetch", hangingFetch());
    const error = await fetchWithTimeout("http://api.test/slow", { timeoutMs: 20 }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 504, code: "TIMEOUT" });
  });

  it("turns a network failure into a NETWORK_ERROR ApiError", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const error = await fetchWithTimeout("http://api.test/down").catch((e) => e);
    expect(error).toMatchObject({ status: 0, code: "NETWORK_ERROR" });
  });

  it("re-throws a caller abort untouched so cancelling stays silent", async () => {
    vi.stubGlobal("fetch", hangingFetch());
    const controller = new AbortController();
    const pending = fetchWithTimeout("http://api.test/x", { signal: controller.signal, timeoutMs: 5_000 }).catch((e) => e);
    controller.abort();
    const error = await pending;
    expect(error).not.toBeInstanceOf(ApiError);
  });

  it("passes the response through when the server answers in time", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("ok", { status: 200 })));
    const res = await fetchWithTimeout("http://api.test/ok");
    expect(res.status).toBe(200);
  });
});
