import { describe, expect, it } from "vitest";
import { buildRequest, canCreatePatients, createPatientSchema, describeFailure, EMPTY_VALUES, type CreatePatientValues } from "@/features/patients/lib/create-patient";

const valid = (over: Partial<CreatePatientValues> = {}): CreatePatientValues => ({ ...EMPTY_VALUES, email: "qa.patient@example.com", ...over });
const issues = (values: CreatePatientValues) => {
  const res = createPatientSchema.safeParse(values);
  return res.success ? {} : Object.fromEntries([...res.error.issues].reverse().map((i) => [i.path[0], i.message]));
};

describe("create patient — validation", () => {
  it("accepts the minimum (email only)", () => expect(issues(valid())).toEqual({}));
  it("requires an email", () => expect(issues(valid({ email: "  " })).email).toMatch(/Enter the patient/));
  it("rejects an invalid email", () => expect(issues(valid({ email: "not-an-email" })).email).toMatch(/valid email/));
  it("rejects an invalid phone, accepts the backend's formats", () => {
    expect(issues(valid({ phoneNumber: "abc" })).phoneNumber).toBeDefined();
    expect(issues(valid({ phoneNumber: "+216 12 345 678" }))).toEqual({});
  });
  it("rejects future and malformed birth dates", () => {
    expect(issues(valid({ birthDate: "2999-01-01" })).birthDate).toMatch(/future/);
    expect(issues(valid({ birthDate: "12/04/1990" })).birthDate).toBeDefined();
    expect(issues(valid({ birthDate: "1890-01-01" })).birthDate).toBeDefined();
    expect(issues(valid({ birthDate: "1990-04-12" }))).toEqual({});
  });
  it("applies the nickname rules", () => {
    expect(issues(valid({ nickname: "a" })).nickname).toBeDefined();
    expect(issues(valid({ nickname: "bad<name>" })).nickname).toBeDefined();
  });
});

describe("create patient — request payload", () => {
  it("invitation: only email, language and track; never a clinician id or account details", () => {
    const req = buildRequest(valid({ track: "ADHD", nickname: "ignored", phoneNumber: "+216 12 345 678" }));
    expect(req).toEqual({ method: "invitation", dto: { email: "qa.patient@example.com", language: "EN", track: "ADHD" } });
  });
  it("account: sends filled optional fields only, trimmed", () => {
    const req = buildRequest(valid({ method: "account", email: " qa@example.com ", nickname: " Sam ", gender: "OTHER", language: "AR" }));
    expect(req).toEqual({ method: "account", dto: { email: "qa@example.com", language: "AR", nickname: "Sam", gender: "OTHER" } });
    expect(JSON.stringify(req)).not.toMatch(/psychologist|clinician|password/i);
  });
});

describe("create patient — failures", () => {
  const f = (status: number, message = "boom", code?: string) => describeFailure({ status, message, code });
  it("401 blocks and says nothing was created", () => expect(f(401)).toMatchObject({ blocking: true, title: expect.stringMatching(/session/) }));
  it("403 surfaces the backend's reason and blocks", () => expect(f(403, "Role denied")).toMatchObject({ blocking: true, message: "Role denied" }));
  it("409 ACCOUNT_EXISTS marks the email and says nothing was created", () => {
    expect(f(409, "x", "ACCOUNT_EXISTS")).toMatchObject({ field: "email", message: expect.stringMatching(/No new record/) });
  });
  it("409 NICKNAME_TAKEN marks the nickname", () => expect(f(409, "x", "NICKNAME_TAKEN").field).toBe("nickname"));
  it("400/422 show the backend message and find the field", () => {
    expect(f(400, "phoneNumber must be a phone number")).toMatchObject({ field: "phoneNumber", message: "phoneNumber must be a phone number" });
    expect(f(422, "birthDate must be a valid ISO 8601 date string").field).toBe("birthDate");
  });
  it("429 asks to wait", () => expect(f(429).title).toMatch(/Too many/));
  it("network failure, timeout and 5xx never claim success or failure: outcome unknown", () => {
    expect(f(0, "x", "NETWORK_ERROR").outcomeUnknown).toBe(true);
    expect(f(504, "x", "TIMEOUT").outcomeUnknown).toBe(true);
    expect(f(500).outcomeUnknown).toBe(true);
  });
});

describe("create patient — roles", () => {
  it("everyone but the care coordinator may create (mirrors the backend's write roles)", () => {
    expect(["PSYCHIATRIST", "PSYCHOLOGIST", "THERAPIST", "NURSE"].every((r) => canCreatePatients(r as never))).toBe(true);
    expect(canCreatePatients("CARE_COORDINATOR")).toBe(false);
  });
});
