import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV === "development";

// A starting policy: only our own origin. Next.js still needs inline scripts
// for hydration; moving to nonces is a later step. Storage hosts are added
// when photos arrive (ADR 0005).
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self' blob:",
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
  outputFileTracingIncludes: { "/**": ["./demo/photos/**/*.jpg"] },
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
};

export default nextConfig;
