import { z } from "zod";
import type { ClinicianRole, CreateInvitationDto, CreatePatientDto } from "@/lib/api/psychologist-types";

/** Same list as the backend's CLINICAL_WRITE_ROLES: everyone but the care coordinator. The backend still decides. */
const CREATE_PATIENT_ROLES: readonly ClinicianRole[] = ["PSYCHIATRIST", "PSYCHOLOGIST", "THERAPIST", "NURSE"];
export const canCreatePatients = (role: ClinicianRole) => CREATE_PATIENT_ROLES.includes(role);

/** Mirrors the backend DTOs (`onboarding.dto.ts`): the backend stays the authority, this only spares a round-trip. */
const NICKNAME = /^[\p{L}\p{N}_.\- ]+$/u;
const PHONE = /^\+?[0-9 ().-]{6,32}$/;
const today = () => new Date().toISOString().slice(0, 10);

export const TRACK_OPTIONS = [
  { value: "ADHD", label: "ADHD" },
  { value: "BIPOLAR", label: "Bipolar" },
  { value: "SCHIZOPHRENIA", label: "Psychosis" },
] as const;

export const GENDER_OPTIONS = [
  { value: "FEMALE", label: "Female" },
  { value: "MALE", label: "Male" },
  { value: "NON_BINARY", label: "Non-binary" },
  { value: "OTHER", label: "Other" },
] as const;

const optional = (schema: z.ZodString) => schema.or(z.literal(""));

export const createPatientSchema = z.object({
  method: z.enum(["invitation", "account"]),
  email: z.string().trim().min(1, "Enter the patient's email address.").max(254, "That email address is too long.").email("Enter a valid email address."),
  language: z.enum(["EN", "AR"]),
  track: z.enum(["", "ADHD", "BIPOLAR", "SCHIZOPHRENIA"]),
  nickname: optional(z.string().trim().min(2, "Use at least 2 characters.").max(30, "Use at most 30 characters.").regex(NICKNAME, "Letters, numbers, spaces, . _ - only.")),
  phoneNumber: optional(z.string().trim().regex(PHONE, "Enter a valid phone number, e.g. +216 12 345 678.")),
  birthDate: optional(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date."))
    .refine((v) => v === "" || (!Number.isNaN(Date.parse(v)) && v <= today()), "Birth date cannot be in the future.")
    .refine((v) => v === "" || v >= "1900-01-01", "Enter a valid birth date."),
  gender: z.enum(["", "MALE", "FEMALE", "NON_BINARY", "OTHER"]),
  country: optional(z.string().trim().max(64, "Use at most 64 characters.")),
});

export type CreatePatientValues = z.infer<typeof createPatientSchema>;

export const EMPTY_VALUES: CreatePatientValues = {
  method: "invitation", email: "", language: "EN", track: "", nickname: "", phoneNumber: "", birthDate: "", gender: "", country: "",
};

export type CreateRequest =
  | { method: "invitation"; dto: CreateInvitationDto }
  | { method: "account"; dto: CreatePatientDto };

/** Only fields the chosen endpoint accepts, and only when filled in: the clinician id is never sent (the token decides). */
export function buildRequest(values: CreatePatientValues): CreateRequest {
  const track = values.track || undefined;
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
      ...(values.birthDate && { birthDate: values.birthDate }),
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
  /** Session expired / no permission: retrying cannot help. */
  blocking?: boolean;
}

const FIELD_HINTS: [FailureField, RegExp][] = [
  ["email", /\bemail\b/i], ["nickname", /\bnickname\b/i], ["phoneNumber", /\bphone/i],
  ["birthDate", /\bbirth/i], ["gender", /\bgender\b/i], ["country", /\bcountry\b/i], ["track", /\btrack\b/i],
];

/** Turns a failed action result into what the clinician should read and which field to mark. */
export function describeFailure(error: { status: number; code?: string; message: string }): Failure {
  const { status, code, message } = error;
  if (code === "NETWORK_ERROR" || code === "TIMEOUT" || status === 0 || status === 504) {
    return { title: "We couldn't confirm the result", message: "The request may or may not have reached the server. Check “Awaiting patient” under Requests before trying again.", outcomeUnknown: true };
  }
  if (status === 401) return { title: "Your session has expired", message: "Sign in again, then retry. Nothing was created.", blocking: true };
  if (status === 403) return { title: "You can't add patients", message: message || "Your role does not allow creating patients. Ask a clinical administrator.", blocking: true };
  if (code === "ACCOUNT_EXISTS") return { title: "This patient already has an account", message: "No new record was created. Use a different address, or ask the VitaMind team to link the existing patient to you.", field: "email" };
  if (code === "NICKNAME_TAKEN") return { title: "That nickname is taken", message: "Choose another nickname, or leave it empty to generate one.", field: "nickname" };
  if (status === 409) return { title: "Conflict", message };
  if (status === 429) return { title: "Too many attempts", message: "You've reached the hourly limit for adding patients. Wait a while before trying again." };
  if (status === 400 || status === 422) return { title: "Please check the form", message, field: FIELD_HINTS.find(([, re]) => re.test(message))?.[0] };
  if (status >= 500) return { title: "The server had a problem", message: "The patient may not have been created. Check “Awaiting patient” under Requests before trying again.", outcomeUnknown: true };
  return { title: "Couldn't add the patient", message };
}
