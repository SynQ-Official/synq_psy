import { describe, expect, it } from "vitest";
import { canAcknowledge } from "./AlertsCenter";

describe("canAcknowledge", () => {
  it("offers Acknowledge for an OPEN or ESCALATED alert, and not once it is taken or closed", () => {
    expect(canAcknowledge("OPEN")).toBe(true);
    expect(canAcknowledge("ESCALATED")).toBe(true);
    expect(canAcknowledge("ACKNOWLEDGED")).toBe(false);
    expect(canAcknowledge("RESOLVED")).toBe(false);
    expect(canAcknowledge("DISMISSED")).toBe(false);
  });
});
