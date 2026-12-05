import "server-only";
import { cookies } from "next/headers";
import { maxAudiencesPerAlbum } from "@/lib/audience";
import { getSiteOrigin } from "@/server/site-origin";

// One cookie per album, holding one access token per audience whose password
// the device entered (ADR 0011). Scripts can't read it, and it's only sent
// over HTTPS once the site has an HTTPS address.
const cookieName = (albumId: string) => `album-access-${albumId}`;

// Tokens are base64url, so a dot can't occur in one
const separator = ".";
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

export const readAccessTokens = async (albumId: string) =>
  ((await cookies()).get(cookieName(albumId))?.value ?? "")
    .split(separator)
    .filter((token) => tokenPattern.test(token))
    .slice(0, maxAudiencesPerAlbum);

export const storeAccessTokens = async (
  albumId: string,
  tokens: readonly string[],
  expiresAt: Date,
) => {
  const secure = (await getSiteOrigin()).startsWith("https:");
  (await cookies()).set(cookieName(albumId), tokens.slice(-maxAudiencesPerAlbum).join(separator), {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    expires: expiresAt,
  });
};

export const clearAccessTokens = async (albumId: string) => {
  (await cookies()).delete(cookieName(albumId));
};
