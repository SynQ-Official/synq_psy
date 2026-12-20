import { NextResponse } from "next/server";
import { apiClient } from "@/lib/api/api-client";
import { ApiError } from "@/lib/api/errors";

/**
 * Same-origin ticket for the live socket: exchanges the clinician token in the httpOnly cookie (refreshing it on 401)
 * for a single-use socket ticket. The browser never reads the token itself.
 */

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const { ticket } = await apiClient<{ ticket: string }>("/v1/realtime/ticket", { method: "POST" });
    return NextResponse.json({ ticket }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    // 401 = signed out; the client backs off instead of retrying in a loop.
    return new NextResponse(null, { status: err instanceof ApiError && err.status ? err.status : 502 });
  }
}
