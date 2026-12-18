import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

/** Origin of the socket.io live channel (same default as lib/live-events.ts), as http(s) and ws(s). */
const realtimeUrl = process.env.NEXT_PUBLIC_REALTIME_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const realtimeOrigin = (() => {
  try {
    return new URL(realtimeUrl).origin;
  } catch {
    return "http://localhost:5000";
  }
})();

/**
 * Content-Security-Policy. Next's own bootstrap is inline, so `script-src` keeps 'unsafe-inline' (a per-request nonce
 * would force every page to render dynamically); it still refuses scripts from any other origin. The API is called
 * from the server (see lib/api/api-client.ts); the browser connects only to this origin and to the live socket
 * (socket.io polls over http and upgrades to ws). 'unsafe-eval' is development only.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${realtimeOrigin} ${realtimeOrigin.replace(/^http/, "ws")}`,
  "media-src 'self' blob: data:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(isProd ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(), payment=()" },
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Dev server logs every Server Action call WITH its arguments: that would print sign-in passwords and patient emails.
  logging: { serverFunctions: false },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
