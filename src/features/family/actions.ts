"use server";

import { toResult } from "@/lib/api/action-result";
import { familyApi, type ApproveFamilyInput, type FamilyPermissions, type FamilyTrack } from "@/lib/api/services/family";
import { monitoringApi } from "@/lib/api/services/monitoring";
import { parentLibraryApi } from "@/lib/api/services/parent-library";

// Every decision returns its result (never throws) so the backend's reason (stale version, missing consent, age rule) reaches the clinician.
export const approveFamily = async (id: string, input: ApproveFamilyInput) => toResult(() => familyApi.approveFamilyRequest(id, input));
export const rejectFamily = async (id: string, version: number, reason: string) => toResult(() => familyApi.rejectFamilyRequest(id, version, reason));
export const suspendFamily = async (id: string, version: number, reason: string) => toResult(() => familyApi.suspendFamilyAccess(id, version, reason));
export const reinstateFamily = async (id: string, version: number) => toResult(() => familyApi.reinstateFamilyAccess(id, version));
export const revokeFamily = async (id: string, version: number, reason: string) => toResult(() => familyApi.revokeFamilyAccess(id, version, reason));
export const updateFamilyPermissions = async (id: string, version: number, permissions: FamilyPermissions) =>
  toResult(() => familyApi.updateFamilyPermissions(id, version, permissions));
export const enableChildSignIn = async (id: string, email: string) => toResult(() => familyApi.enableChildSignIn(id, email));
export const setChildTrack = async (childId: string, track: FamilyTrack, reason: string) => toResult(() => familyApi.setChildTrack(childId, track, reason));
export const loadFamilyObservations = async (id: string) => toResult(() => familyApi.familyObservations(id));
export const loadFamilyReport = async (id: string, from: string, to: string) => toResult(() => familyApi.clinicalReport(id, from, to));
export const loadFamilyResources = async (id: string) => toResult(() => familyApi.sentResources(id));
export const loadSendableResources = async () => toResult(() => parentLibraryApi.list({ status: "APPROVED" }));
export const sendFamilyResource = async (id: string, itemId: string) => toResult(() => familyApi.sendResource(id, itemId));
export const removeFamilyResource = async (id: string, itemId: string) => toResult(() => familyApi.removeResource(id, itemId));
// Strain alerts are stored against the child; acknowledge and resolve reuse the dashboard alert actions.
export const loadChildStrainAlerts = async (childId: string) =>
  toResult(async () => (await monitoringApi.listAlerts({ patientId: childId, limit: 100 })).data.filter((alert) => alert.type === "CAREGIVER_STRAIN"));
