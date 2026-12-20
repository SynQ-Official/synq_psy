import { describe, expect, it } from "vitest";
import { ActionError, errorMessage, toResult, unwrap, unwrapped } from "@/lib/api/action-result";
import { ApiError } from "@/lib/api/errors";

describe("toResult", () => {
  it("wraps a successful value", async () => {
    await expect(toResult(async () => ({ id: "n1" }))).resolves.toEqual({ ok: true, data: { id: "n1" } });
  });

  it("returns a backend failure with its message, status and code instead of throwing", async () => {
    const result = await toResult(async () => {
      throw new ApiError("Only a psychiatrist can do this", 403, "FORBIDDEN_ROLE");
    });
    expect(result).toEqual({ ok: false, message: "Only a psychiatrist can do this", status: 403, code: "FORBIDDEN_ROLE", errors: [] });
  });

  it("lets anything that is not an ApiError escape (redirects, programming errors)", async () => {
    await expect(toResult(async () => { throw new Error("NEXT_REDIRECT"); })).rejects.toThrow("NEXT_REDIRECT");
  });
});

describe("unwrap / unwrapped", () => {
  it("returns the data of a success", () => {
    expect(unwrap({ ok: true, data: 7 })).toBe(7);
  });

  it("throws an ActionError that keeps the backend message, status and code", () => {
    const error = (() => {
      try {
        return unwrap({ ok: false, message: "Sessions are scheduled during this absence", status: 409, code: "AFFECTS_SESSIONS" });
      } catch (e) {
        return e as ActionError;
      }
    })() as ActionError;
    expect(error).toBeInstanceOf(ActionError);
    expect(error).toMatchObject({ message: "Sessions are scheduled during this absence", status: 409, code: "AFFECTS_SESSIONS" });
  });

  it("never reports success for a failed action", async () => {
    const failing = async (_id: string) => ({ ok: false as const, message: "Patient not found", status: 404 });
    await expect(unwrapped(failing)("p1")).rejects.toThrow("Patient not found");
  });

  it("forwards the arguments and returns the data of a successful action", async () => {
    const ok = async (a: number, b: number) => ({ ok: true as const, data: a + b });
    await expect(unwrapped(ok)(2, 3)).resolves.toBe(5);
  });
});

describe("errorMessage", () => {
  it("shows the backend's own text for backend errors and the fallback for anything else", () => {
    expect(errorMessage(new ActionError("Too many requests", 429), "Could not save")).toBe("Too many requests");
    expect(errorMessage(new ApiError("Could not reach the server.", 0, "NETWORK_ERROR"), "Could not save")).toBe("Could not reach the server.");
    expect(errorMessage(new Error("Server Components render error digest 123"), "Could not save")).toBe("Could not save");
    expect(errorMessage("weird", "Could not save")).toBe("Could not save");
  });
});
