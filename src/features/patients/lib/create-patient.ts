import { z } from "zod";
import type { ClinicianRole, CreateInvitationDto, CreatePatientDto } from "@/lib/api/psychologist-types";
import type { T } from "@/i18n/server";
import { phoneIssue } from "@/lib/phone";
import { fieldErrorMessage } from "@/lib/api/field-errors";
import type { FieldError } from "@/lib/api/errors";

/** Same list as the backend's CLINICAL_WRITE_ROLES: everyone but the care coordinator. The backend still decides. */
const CREATE_PATIENT_ROLES: readonly ClinicianRole[] = ["PSYCHIATRIST", "PSYCHOLOGIST", "THERAPIST", "NURSE"];
export const canCreatePatients = (role: ClinicianRole) => CREATE_PATIENT_ROLES.includes(role);

/** Mirrors the backend DTOs (`onboarding.dto.ts`): the backend stays the authority, this only spares a round-trip. */
const NICKNAME = /^[\p{L}\p{N}_.\- ]+$/u;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** UTC calendar day, like the backend (`synq_backend/src/auth/age.ts`). */
export const todayIso = () => new Date().toISOString().slice(0, 10);

/** Parses YYYY-MM-DD as a UTC calendar date. Null for anything that is not a real day (e.g. 2001-02-30). Mirrors the backend. */
export function parseCalendarDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

/** Adult = 18 or more whole UTC years on `today`. A birthday not yet reached does not count (29 Feb is reached on 1 Mar in non-leap years). */
export function isAdult(birthDate: string, today: Date): boolean {
  const birth = parseCalendarDate(birthDate);
  if (!birth) return false;
  const years = today.getUTCFullYear() - birth.getUTCFullYear();
  const birthdayNotReached = today.getUTCMonth() < birth.getUTCMonth()
    || (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() < birth.getUTCDate());
  return years - (birthdayNotReached ? 1 : 0) >= 18;
}

/** Labels are i18n keys (namespace `patientCreate`), resolved by the component with `t`. */
export const TRACK_OPTIONS = [
  { value: "ADHD", labelKey: "patientCreate.track.options.ADHD" },
  { value: "BIPOLAR", labelKey: "patientCreate.track.options.BIPOLAR" },
  { value: "SCHIZOPHRENIA", labelKey: "patientCreate.track.options.SCHIZOPHRENIA" },
] as const;

export const GENDER_OPTIONS = [
  { value: "FEMALE", labelKey: "patientCreate.gender.options.FEMALE" },
  { value: "MALE", labelKey: "patientCreate.gender.options.MALE" },
  { value: "NON_BINARY", labelKey: "patientCreate.gender.options.NON_BINARY" },
  { value: "OTHER", labelKey: "patientCreate.gender.options.OTHER" },
] as const;

type AccountDetails = { nickname: string; phoneNumber: string; birthDate: string; country: string };

/**
 * Account-only fields. Empty means "not given". Checked only for the account method: the invitation form hides these fields,
 * so a stale value must never block it. Each field is checked on its raw value first, then on its trimmed value.
 */
function accountDetailErrors(v: AccountDetails, t: T): { path: keyof AccountDetails; message: string }[] {
  const errors: { path: keyof AccountDetails; message: string }[] = [];
  if (v.nickname !== "") {
    const nickname = v.nickname.trim();
    const message = nickname.length < 2 ? t("patientCreate.errors.nicknameMin")
      : nickname.length > 30 ? t("patientCreate.errors.nicknameMax")
        : !NICKNAME.test(nickname) ? t("patientCreate.errors.nicknameChars") : null;
    if (message) errors.push({ path: "nickname", message });
  }
  const phone = v.phoneNumber.trim() === "" ? null : phoneIssue(v.phoneNumber);
  if (v.phoneNumber !== "" && phone) errors.push({ path: "phoneNumber", message: fieldErrorMessage(phone, t) });
  {
    const message = v.birthDate === "" ? t("patientCreate.errors.birthRequired")
      : !DATE.test(v.birthDate) ? t("patientCreate.errors.birthFormat")
      : parseCalendarDate(v.birthDate) === null ? t("patientCreate.errors.birthInvalid")
        : v.birthDate > todayIso() ? t("patientCreate.errors.birthFuture")
          : v.birthDate < "1900-01-01" ? t("patientCreate.errors.birthInvalid")
            : !isAdult(v.birthDate, new Date()) ? t("patientCreate.errors.birthMinor") : null;
    if (message) errors.push({ path: "birthDate", message });
  }
  if (v.country !== "" && v.country.trim().length > 64) errors.push({ path: "country", message: t("patientCreate.errors.countryMax") });
  return errors;
}

/** Zod factory (messages come from `t`, like `makeNewPasswordSchema`). */
export function makeCreatePatientSchema(t: T) {
  return z
    .object({
      method: z.enum(["invitation", "account"]),
      email: z.string().trim().min(1, t("patientCreate.errors.emailRequired")).max(254, t("patientCreate.errors.emailTooLong")).email(t("patientCreate.errors.emailInvalid")),
      language: z.enum(["EN", "AR"]),
      // "" = nothing chosen yet. The pipe makes the parsed value strictly MIRA or ASSIGNED.
      pathway: z.enum(["", "MIRA", "ASSIGNED"]).pipe(z.enum(["MIRA", "ASSIGNED"], { message: t("patientCreate.errors.pathwayRequired") })),
      track: z.enum(["", "ADHD", "BIPOLAR", "SCHIZOPHRENIA"]),
      // Account-only details: validated in superRefine, so they are plain strings here.
      nickname: z.string(),
      phoneNumber: z.string(),
      birthDate: z.string(),
      gender: z.enum(["", "MALE", "FEMALE", "NON_BINARY", "OTHER"]),
      country: z.string(),
    })
    .superRefine((values, ctx) => {
      if (values.pathway === "ASSIGNED" && values.track === "") {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["track"], message: t("patientCreate.errors.trackRequired") });
      }
      if (values.method === "account") {
        for (const error of accountDetailErrors(values, t)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [error.path], message: error.message });
      }
    });
}

export type CreatePatientSchema = ReturnType<typeof makeCreatePatientSchema>;
/** Parsed values: the pathway is always MIRA or ASSIGNED. */
export type CreatePatientValues = z.output<CreatePatientSchema>;
/** Form state: the pathway starts as "" until the clinician decides. */
export type CreatePatientInput = z.input<CreatePatientSchema>;

export const EMPTY_VALUES: CreatePatientInput = {
  method: "invitation", email: "", language: "EN", pathway: "", track: "", nickname: "", phoneNumber: "", birthDate: "", gender: "", country: "",
};

export type CreateRequest =
  | { method: "invitation"; dto: CreateInvitationDto }
  | { method: "account"; dto: CreatePatientDto };

/** Only fields the chosen endpoint accepts, and only when filled in: the clinician id is never sent (the token decides). The track is sent only on the ASSIGNED pathway. */
export function buildRequest(values: CreatePatientInput): CreateRequest {
  const track = values.pathway === "ASSIGNED" && values.track ? values.track : undefined;
  const email = values.email.trim();
  if (values.method === "invitation") return { method: "invitation", dto: { email, language: values.language, ...(track && { track }) } };
  const text = (v: string) => v.trim() || undefined;
  return {
    method: "account",
    dto: {
      email,
      language: values.language,
      ...(track && { track }),
      ...(text(values.nickname) && { nickname: text(values.nickname) }),
      ...(text(values.phoneNumber) && { phoneNumber: text(values.phoneNumber) }),
      birthDate: values.birthDate,
      ...(values.gender && { gender: values.gender }),
      ...(text(values.country) && { country: text(values.country) }),
    },
  };
}

export type FailureField = "email" | "nickname" | "phoneNumber" | "birthDate" | "gender" | "country" | "track";

export interface Failure {
  title: string;
  message: string;
  /** Field the backend message is about, when it can be told. */
  field?: FailureField;
  /** True when the request may have reached the backend: check before sending again. */
  outcomeUnknown?: boolean;
  /** Session expired / no permission: retrying cannot help. `action` is the link to offer instead of retrying. */
  blocking?: boolean;
  action?: { href: string; labelKey: "patientCreate.actions.signIn" | "patientCreate.actions.backToPatients" };
}

const FIELD_NAMES: readonly string[] = ["email", "nickname", "phoneNumber", "birthDate", "gender", "country", "track"];

const FIELD_HINTS: [FailureField, RegExp][] = [
  ["email", /\bemail\b/i], ["nickname", /\bnickname\b/i], ["phoneNumber", /\bphone/i],
  ["birthDate", /\bbirth/i], ["gender", /\bgender\b/i], ["country", /\bcountry\b/i], ["track", /\btrack\b/i],
];

/** Turns a failed action result into what the clinician should read and which field to mark. */
export function describeFailure(error: { status: number; code?: string; message: string; errors?: FieldError[] }, t: T): Failure {
  const { status, code, message, errors } = error;
  if (code === "NETWORK_ERROR" || code === "TIMEOUT" || status === 0 || status === 504) {
    return { title: t("patientCreate.failure.unknownTitle"), message: t("patientCreate.failure.unknownMessage"), outcomeUnknown: true };
  }
  if (status === 401) return { title: t("patientCreate.failure.sessionTitle"), message: t("patientCreate.failure.sessionMessage"), blocking: true, action: { href: "/signin", labelKey: "patientCreate.actions.signIn" } };
  if (status === 403) return { title: t("patientCreate.failure.forbiddenTitle"), message: message || t("patientCreate.failure.forbiddenMessage"), blocking: true, action: { href: "/dashboard/patients", labelKey: "patientCreate.actions.backToPatients" } };
  if (code === "ACCOUNT_EXISTS") return { title: t("patientCreate.failure.accountExistsTitle"), message: t("patientCreate.failure.accountExistsMessage"), field: "email" };
  if (code === "NICKNAME_TAKEN") return { title: t("patientCreate.failure.nicknameTakenTitle"), message: t("patientCreate.failure.nicknameTakenMessage"), field: "nickname" };
  // Backend age rejections (adults only): the birth date is the field to fix.
  if (code === "UNDER_18") return { title: t("patientCreate.failure.checkFormTitle"), message: t("patientCreate.errors.birthMinor"), field: "birthDate" };
  if (code === "INVALID_BIRTH_DATE") return { title: t("patientCreate.failure.checkFormTitle"), message: t("patientCreate.errors.birthInvalid"), field: "birthDate" };
  if (status === 409) return { title: t("patientCreate.failure.conflictTitle"), message };
  if (status === 429) return { title: t("patientCreate.failure.rateTitle"), message: t("patientCreate.failure.rateMessage") };
  // The API names the refused field and says why; its English sentence is only the fallback for an older answer.
  const named = (errors ?? []).find((e) => FIELD_NAMES.includes(e.field as FailureField));
  if (named && (status === 400 || status === 422)) {
    return { title: t("patientCreate.failure.checkFormTitle"), message: fieldErrorMessage(named.code, t), field: named.field as FailureField };
  }
  if (status === 400 || status === 422) return { title: t("patientCreate.failure.checkFormTitle"), message, field: FIELD_HINTS.find(([, re]) => re.test(message))?.[0] };
  if (status >= 500) return { title: t("patientCreate.failure.serverTitle"), message: t("patientCreate.failure.serverMessage"), outcomeUnknown: true };
  return { title: t("patientCreate.failure.genericTitle"), message };
}
