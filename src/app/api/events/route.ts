import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { setAuthCookies } from "@/lib/api/api-client";
import { API_BASE, LEGACY_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, TOKEN_COOKIE } from "@/lib/api/config";
import { refreshSession } from "@/lib/api/refresh";

/** Same-origin live stream: relays the API's event stream with the clinician token from the httpOnly cookie. */

export const dynamic = "force-dynamic";

const SSE_HEADERS = { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" };

export async function GET(req: NextRequest) {
  const store = await cookies();
  const lastEventId = req.headers.get("last-event-id");
  const open = (token: string) =>
    fetch(`${API_BASE}/v1/events`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream", ...(lastEventId ? { "Last-Event-ID": lastEventId } : {}) },
      cache: "no-store",
      // Closing the browser tab closes the upstream stream too.
      signal: req.signal,
    });

  try {
    const token = store.get(TOKEN_COOKIE)?.value ?? store.get(LEGACY_TOKEN_COOKIE)?.value;
    let res = token ? await open(token) : null;
    if (!res || res.status === 401) {
      const refreshToken = store.get(REFRESH_TOKEN_COOKIE)?.value;
      const session = refreshToken ? await refreshSession(refreshToken) : null;
      if (!session) return new NextResponse(null, { status: 401 });
      await setAuthCookies(session.accessToken, session.refreshToken);
      res = await open(session.accessToken);
    }
    if (!res.ok || !res.body) return new NextResponse(null, { status: res.status });
    return new NextResponse(res.body, { headers: SSE_HEADERS });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
