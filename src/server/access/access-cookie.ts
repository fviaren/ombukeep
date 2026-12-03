import "server-only";
import { cookies } from "next/headers";
import { getSiteOrigin } from "@/server/site-origin";

// One cookie per album, holding the device's access token. Scripts can't
// read it, and it's only sent over HTTPS once the site has an HTTPS address.
const cookieName = (albumId: string) => `album-access-${albumId}`;

export const readAccessToken = async (albumId: string) =>
  (await cookies()).get(cookieName(albumId))?.value ?? null;

export const storeAccessToken = async (albumId: string, token: string, expiresAt: Date) => {
  const secure = (await getSiteOrigin()).startsWith("https:");
  (await cookies()).set(cookieName(albumId), token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    expires: expiresAt,
  });
};

export const clearAccessToken = async (albumId: string) => {
  (await cookies()).delete(cookieName(albumId));
};
