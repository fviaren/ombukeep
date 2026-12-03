import "server-only";
import { headers } from "next/headers";
import { env } from "@/server/env";

export const vercelOrigins = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
  .filter((host): host is string => Boolean(host))
  .map((host) => `https://${host}`);

// The address in emails and QR codes. Production sets BETTER_AUTH_URL, and
// previews use their branch address. Locally it's left open, because the dev
// server may get any port.
export const configuredSiteOrigin = env.BETTER_AUTH_URL ?? vercelOrigins.at(-1);

const localHost = /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

export const getSiteOrigin = async () => {
  if (configuredSiteOrigin) return new URL(configuredSiteOrigin).origin;
  // The Host header comes from the browser, so only local addresses are
  // trusted; anything else would let a request choose what QR codes point to
  const host = (await headers()).get("host") ?? "";
  if (!localHost.test(host)) {
    throw new Error("Set BETTER_AUTH_URL to the site's address to create links.");
  }
  return `http://${host}`;
};
