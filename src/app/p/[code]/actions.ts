"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { shortLinkCopy } from "@/content/short-links";
import { shortCodeSchema, shortLinkPath } from "@/lib/short-code";
import {
  clearAccessTokens,
  readAccessTokens,
  storeAccessTokens,
} from "@/server/access/access-cookie";
import { findAudienceByPassword, isPageVisibleTo } from "@/server/access/audiences";
import { clientAddress } from "@/server/access/client-address";
import {
  createAccessGrant,
  deleteAccessGrants,
  findAccessByTokens,
  removeUnusableGrants,
} from "@/server/access/grants";
import {
  isGuessingBlocked,
  recordWrongGuess,
  removeEndedGuessWindows,
} from "@/server/access/guess-limits";
import { db } from "@/server/db/client";
import { resolveShortLink } from "@/server/short-links/queries";

export type UnlockState = { status: "idle" } | { status: "error"; message: string };

const passwordSchema = z.string().max(256);

// Unlocks the album behind a short link on this device, for the audience whose
// password was entered (ADR 0001, ADR 0011). Every failure gets the same
// answer, whether or not the album has a password.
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
  const audienceId = password.success
    ? await findAudienceByPassword(db, target.albumId, password.data)
    : null;
  if (!audienceId) {
    await recordWrongGuess(db, target.albumId, address);
    return { status: "error", message: shortLinkCopy.locked.wrongPassword };
  }
  // A password of another audience answers like a wrong one, so a hidden page
  // looks like any private page (ADR 0011). It isn't a guess, so it isn't
  // counted as one.
  if (!(await isPageVisibleTo(db, target.pageId, audienceId))) {
    return { status: "error", message: shortLinkCopy.locked.wrongPassword };
  }

  // Audiences the device unlocked before stay unlocked
  const { validTokens } = await findAccessByTokens(
    db,
    target.albumId,
    await readAccessTokens(target.albumId),
  );
  const grant = await createAccessGrant(db, { albumId: target.albumId, audienceId });
  await storeAccessTokens(target.albumId, [...validTokens, grant.token], grant.expiresAt);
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
    await deleteAccessGrants(db, target.albumId, await readAccessTokens(target.albumId));
    await clearAccessTokens(target.albumId);
  }
  redirect(shortLinkPath(code.data));
};
