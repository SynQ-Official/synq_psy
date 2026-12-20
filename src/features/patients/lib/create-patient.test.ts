import { describe, expect, it } from "vitest";
import {
  buildRequest, canCreatePatients, describeFailure, EMPTY_VALUES, isAdult, makeCreatePatientSchema, type CreatePatientInput,
} from "@/features/patients/lib/create-patient";
import { MESSAGES } from "@/i18n/messages";
import type { T } from "@/i18n/server";
import { translate } from "@/i18n/translate";

const t: T = (key, vars) => translate(MESSAGES.en, "en", key, vars);
const schema = makeCreatePatientSchema(t);
const MINOR = "SynQ adult accounts are for people aged 18 and over. For a child or teenager, use the family flow (parent-led account).";

const valid = (over: Partial<CreatePatientInput> = {}): CreatePatientInput => ({ ...EMPTY_VALUES, email: "qa.patient@example.com", pathway: "MIRA", birthDate: "1990-04-12", ...over });
const issues = (values: CreatePatientInput) => {
  const res = schema.safeParse(values);
  return res.success ? {} : Object.fromEntries([...res.error.issues].reverse().map((i) => [i.path[0], i.message]));
};

describe("create patient — validation", () => {
  it("accepts the minimum (email and a decided pathway)", () => expect(issues(valid())).toEqual({}));
  it("requires a birth date on a direct account", () => {
    expect(issues(valid({ method: "account", birthDate: "" })).birthDate).toBe("Enter the birth date.");
    expect(issues(valid({ method: "invitation", birthDate: "" }))).toEqual({});
  });
  it("requires an email", () => expect(issues(valid({ email: "  " })).email).toMatch(/Enter the patient/));
  it("rejects an invalid email", () => expect(issues(valid({ email: "not-an-email" })).email).toMatch(/valid email/));
  it("rejects an invalid phone, accepts the backend's formats (account)", () => {
    expect(issues(valid({ method: "account", phoneNumber: "abc" })).phoneNumber).toBeDefined();
    expect(issues(valid({ method: "account", phoneNumber: "+216 20 123 456" }))).toEqual({});
    expect(issues(valid({ method: "account", phoneNumber: "+971 50 123 4567" }))).toEqual({});
  });
  it.each([
    ["20 123 456", "Start the number with the country code"],
    ["+216 12 345 678", "does not exist in its country"],
    ["+216 12 345", "wrong number of digits"],
  ])("explains why the phone %s is refused (account)", (phoneNumber, message) => {
    expect(issues(valid({ method: "account", phoneNumber })).phoneNumber).toContain(message);
  });
  it("does not check a stale phone on the invitation form", () => {
    expect(issues(valid({ method: "invitation", phoneNumber: "abc" }))).toEqual({});
  });
  it("rejects future, impossible and malformed birth dates (account)", () => {
    expect(issues(valid({ method: "account", birthDate: "2999-01-01" })).birthDate).toMatch(/future/);
    expect(issues(valid({ method: "account", birthDate: "12/04/1990" })).birthDate).toBeDefined();
    expect(issues(valid({ method: "account", birthDate: "1890-01-01" })).birthDate).toBeDefined();
    expect(issues(valid({ method: "account", birthDate: "1990-04-12" }))).toEqual({});
  });
  it("rejects a calendar-impossible birth date", () => {
    expect(issues(valid({ method: "account", birthDate: "2001-02-30" })).birthDate).toBe("Enter a valid birth date.");
  });
  it("applies the nickname rules (account)", () => {
    expect(issues(valid({ method: "account", nickname: "a" })).nickname).toBeDefined();
    expect(issues(valid({ method: "account", nickname: "bad<name>" })).nickname).toBeDefined();
  });
  it("ignores hidden account-only fields on an invitation", () => {
    expect(issues(valid({ method: "invitation", nickname: "a", phoneNumber: "abc", birthDate: "2015-01-01", country: "x".repeat(70) }))).toEqual({});
  });
});

describe("create patient — care pathway", () => {
  it("no decision is preselected: the clinician must choose", () => {
    expect(EMPTY_VALUES.pathway).toBe("");
    expect(issues(valid({ pathway: "" })).pathway).toBe("Choose how the care path is set.");
  });
  it("ASSIGNED requires a care path", () => {
    expect(issues(valid({ pathway: "ASSIGNED", track: "" })).track).toBe("Choose a care path.");
  });
  it("ASSIGNED with a path, and MIRA without one, are valid", () => {
    expect(issues(valid({ pathway: "ASSIGNED", track: "BIPOLAR" }))).toEqual({});
    expect(issues(valid({ pathway: "MIRA", track: "" }))).toEqual({});
  });
});

describe("create patient — adults only", () => {
  it("turns 18 on the UTC birthday itself, not the day before", () => {
    const before = new Date(Date.UTC(2026, 5, 14, 23, 59, 59));
    const birthday = new Date(Date.UTC(2026, 5, 15, 0, 0, 0));
    expect(isAdult("2008-06-15", before)).toBe(false);
    expect(isAdult("2008-06-15", birthday)).toBe(true);
  });
  it("counts the 29 February birthday as reached on 1 March in a non-leap year", () => {
    expect(isAdult("2008-02-29", new Date(Date.UTC(2026, 1, 28)))).toBe(false);
    expect(isAdult("2008-02-29", new Date(Date.UTC(2026, 2, 1)))).toBe(true);
  });
  it("treats malformed and impossible dates as not adult", () => {
    expect(isAdult("15/06/2008", new Date(Date.UTC(2030, 0, 1)))).toBe(false);
    expect(isAdult("2001-02-30", new Date(Date.UTC(2030, 0, 1)))).toBe(false);
  });
  it("blocks a minor on an account, but not on an invitation", () => {
    expect(issues(valid({ method: "account", birthDate: "2015-01-01" })).birthDate).toBe(MINOR);
    expect(issues(valid({ method: "invitation", birthDate: "2015-01-01" }))).toEqual({});
  });
});

describe("create patient — request payload", () => {
  it("invitation: only email, language and track; never a clinician id or account details", () => {
    const req = buildRequest(valid({ pathway: "ASSIGNED", track: "ADHD", nickname: "ignored", phoneNumber: "+216 12 345 678" }));
    expect(req).toEqual({ method: "invitation", dto: { email: "qa.patient@example.com", language: "EN", track: "ADHD" } });
  });
  it("MIRA never sends a track, even with a stale value", () => {
    const invitation = buildRequest(valid({ track: "ADHD" }));
    const account = buildRequest(valid({ method: "account", track: "BIPOLAR" }));
    expect("track" in invitation.dto).toBe(false);
    expect("track" in account.dto).toBe(false);
  });
  it("account: sends filled optional fields only, trimmed", () => {
    const req = buildRequest(valid({ method: "account", email: " qa@example.com ", nickname: " Sam ", gender: "OTHER", language: "AR" }));
    expect(req).toEqual({ method: "account", dto: { email: "qa@example.com", language: "AR", birthDate: "1990-04-12", nickname: "Sam", gender: "OTHER" } });
    expect(JSON.stringify(req)).not.toMatch(/psychologist|clinician|password/i);
  });
});

describe("create patient — failures", () => {
  const f = (status: number, message = "boom", code?: string) => describeFailure({ status, message, code }, t);
  it("names the refused field and says why from the API's errors[], not from its English text", () => {
    const failure = describeFailure({ status: 400, message: "phoneNumber is not valid", errors: [{ field: "phoneNumber", code: "phoneNotValid" }] }, t);
    expect(failure.field).toBe("phoneNumber");
    expect(failure.message).toBe("This number does not exist in its country. Check it.");
  });
  it("gives an unknown code a generic message, never the API's English", () => {
    const failure = describeFailure({ status: 400, message: "email must be fancy", errors: [{ field: "email", code: "brandNewCode" }] }, t);
    expect(failure).toMatchObject({ field: "email", message: "Check this value and try again." });
  });
  it("ignores an errors[] entry for a field this form does not have", () => {
    expect(describeFailure({ status: 400, message: "boom", errors: [{ field: "other", code: "isNotEmpty" }] }, t).field).toBeUndefined();
  });
  it("401 blocks and says nothing was created, and offers sign-in", () => {
    expect(f(401)).toMatchObject({ blocking: true, title: expect.stringMatching(/session/), action: { href: "/signin" } });
  });
  it("403 surfaces the backend's reason, blocks, and offers the patients list", () => {
    expect(f(403, "Role denied")).toMatchObject({ blocking: true, message: "Role denied", action: { href: "/dashboard/patients" } });
  });
  it("409 ACCOUNT_EXISTS marks the email and says nothing was created", () => {
    expect(f(409, "x", "ACCOUNT_EXISTS")).toMatchObject({ field: "email", message: expect.stringMatching(/No new record/) });
  });
  it("409 NICKNAME_TAKEN marks the nickname", () => expect(f(409, "x", "NICKNAME_TAKEN").field).toBe("nickname"));
  it("UNDER_18 and INVALID_BIRTH_DATE mark the birth date with the check-the-form title", () => {
    expect(f(422, "x", "UNDER_18")).toMatchObject({ field: "birthDate", title: "Please check the form", message: MINOR });
    expect(f(422, "x", "INVALID_BIRTH_DATE")).toMatchObject({ field: "birthDate", message: "Enter a valid birth date." });
  });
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
