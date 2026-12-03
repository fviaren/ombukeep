"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { shortLinkCopy } from "@/content/short-links";
import { shortCodeSchema, shortLinkPath } from "@/lib/short-code";
import { clearAccessToken, readAccessToken, storeAccessToken } from "@/server/access/access-cookie";
import { findAlbumPasswordHash } from "@/server/access/album-password";
import { clientAddress } from "@/server/access/client-address";
import { createAccessGrant, deleteAccessGrant, removeUnusableGrants } from "@/server/access/grants";
import {
  isGuessingBlocked,
  recordWrongGuess,
  removeEndedGuessWindows,
} from "@/server/access/guess-limits";
import { verifyAlbumPassword } from "@/server/access/password-hash";
import { db } from "@/server/db/client";
import { resolveShortLink } from "@/server/short-links/queries";

export type UnlockState = { status: "idle" } | { status: "error"; message: string };

const passwordSchema = z.string().max(256);

// Unlocks the album behind a short link on this device (ADR 0001). Every
// failure gets the same answer, whether or not the album has a password.
export const unlockAction = async (
  rawCode: string,
  _previous: UnlockState,
  formData: FormData,
): Promise<UnlockState> => {
  const code = shortCodeSchema.safeParse(rawCode);
  if (!code.success) redirect("/");
  const target = await resolveShortLink(db, code.data, null);
  // The link itself explains why there's nothing to unlock
  if (target.status !== "found") redirect(shortLinkPath(code.data));

  const password = passwordSchema.safeParse(formData.get("password") ?? "");
  const address = clientAddress(await headers());
  if (await isGuessingBlocked(db, target.albumId, address)) {
    return { status: "error", message: shortLinkCopy.locked.tooManyGuesses };
  }
  const hash = await findAlbumPasswordHash(db, target.albumId);
  if (!password.success || !(await verifyAlbumPassword(password.data, hash))) {
    await recordWrongGuess(db, target.albumId, address);
    return { status: "error", message: shortLinkCopy.locked.wrongPassword };
  }

  const grant = await createAccessGrant(db, target.albumId);
  await storeAccessToken(target.albumId, grant.token, grant.expiresAt);
  await removeUnusableGrants(db, target.albumId);
  await removeEndedGuessWindows(db, target.albumId);
  redirect(shortLinkPath(code.data));
};

// Locks the album again on this device only
export const forgetDeviceAction = async (rawCode: string) => {
  const code = shortCodeSchema.safeParse(rawCode);
  if (!code.success) redirect("/");
  const target = await resolveShortLink(db, code.data, null);
  if (target.status === "found") {
    const token = await readAccessToken(target.albumId);
    if (token) await deleteAccessGrant(db, target.albumId, token);
    await clearAccessToken(target.albumId);
  }
  redirect(shortLinkPath(code.data));
};
