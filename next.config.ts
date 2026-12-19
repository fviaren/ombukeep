import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV === "development";

// Photos and videos are shown from, and uploaded straight to, our R2 account's own
// address (ADR 0005, ADR 0016). Only that account, never all of R2. Without
// R2 settings, photos come from this site (the local storage).
const photoStorageOrigin = process.env.R2_ACCOUNT_ID
  ? ` https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
  : "";

// Only our own origin and the photo storage. Next.js still needs inline
// scripts for hydration; moving to nonces is a later step.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${photoStorageOrigin}`,
  "font-src 'self'",
  `connect-src 'self'${photoStorageOrigin}`,
  `media-src 'self' blob:${photoStorageOrigin}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  // Private pages must never leak their address to other sites (ADR 0001)
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // PGlite ships WebAssembly files that must not be bundled
  serverExternalPackages: ["@electric-sql/pglite"],
  // The demo photos are read from disk when the demo is created or reset,
  // which can happen in any server function (ADR 0014)
  outputFileTracingIncludes: { "/**": ["./demo/photos/**/*.jpg", "./demo/test-videos/*"] },
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
};

export default nextConfig;
