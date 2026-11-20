"use server";

import { toResult } from "@/lib/api/action-result";
import { psychologistApi, type CompleteSessionDto, type CreateSessionDto, type UpdateSessionDto } from "@/lib/api/psychologist";

export async function getSessionsServer(filters?: Parameters<typeof psychologistApi.listSessions>[0]) {
  return toResult(() => psychologistApi.listSessions(filters));
}

export async function createSession(dto: CreateSessionDto) {
  return toResult(() => psychologistApi.createSession(dto));
}

export async function updateSession(sessionId: string, dto: UpdateSessionDto) {
  return toResult(() => psychologistApi.updateSession(sessionId, dto));
}

export async function completeSession(sessionId: string, dto: CompleteSessionDto) {
  return toResult(() => psychologistApi.completeSession(sessionId, dto));
}
