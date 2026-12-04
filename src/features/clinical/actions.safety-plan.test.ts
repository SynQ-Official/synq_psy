import { beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (path: string) => revalidatePath(path) }));

const updateSafetyPlan = vi.fn();
vi.mock("@/lib/api/psychologist", () => ({ psychologistApi: { updateSafetyPlan: (...args: unknown[]) => updateSafetyPlan(...args) } }));

import { ApiError } from "@/lib/api/errors";
import { updateSafetyPlanAction } from "@/features/clinical/actions";

beforeEach(() => {
  revalidatePath.mockReset();
  updateSafetyPlan.mockReset();
});

describe("updateSafetyPlanAction", () => {
  it("revalidates the patient page after a successful save so back/forward cannot show stale text", async () => {
    updateSafetyPlan.mockResolvedValue({ instructions: "Call the duty line.", instructionsUpdatedAt: "2026-12-03T10:00:00.000Z" });
    const result = await updateSafetyPlanAction("p1", "Call the duty line.");
    expect(result).toEqual({ ok: true, data: { instructions: "Call the duty line.", instructionsUpdatedAt: "2026-12-03T10:00:00.000Z" } });
    expect(updateSafetyPlan).toHaveBeenCalledWith("p1", "Call the duty line.");
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard/patients/p1");
  });

  it("does not revalidate when the save fails", async () => {
    updateSafetyPlan.mockRejectedValue(new ApiError("Forbidden", 403, "FORBIDDEN"));
    const result = await updateSafetyPlanAction("p1", null);
    expect(result).toMatchObject({ ok: false, status: 403 });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
