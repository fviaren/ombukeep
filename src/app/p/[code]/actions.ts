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
import { loadVisitorAlbum } from "@/server/visitor/queries";

export type UnlockState = { status: "idle" } | { status: "error"; message: string };

const passwordSchema = z.string().max(256);

// Unlocks the album behind a short link on this device, for the audience whose
// password was entered (ADR 0001, ADR 0011). A wrong password gets the same
// answer whether or not the album has one. A right one always opens what it
// can, and the screens say so when that isn't the scanned page (ADR 0024).
export const unlockAction = async (
  rawCode: string,
  _previous: UnlockState,
  formData: FormData,
): Promise<UnlockState> => {
  const code = shortCodeSchema.safeParse(rawCode);
  if (!code.success) redirect("/");
  const target = await resolveShortLink(db, code.data, null);
  // The link itself explains why there's nothing to unlock
  if (target.status !== "found" && target.status !== "page-deleted") {
    redirect(shortLinkPath(code.data));
  }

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

  // Audiences the device unlocked before stay unlocked
  const before = await findAccessByTokens(
    db,
    target.albumId,
    await readAccessTokens(target.albumId),
  );
  const isOpenAlready =
    before.access?.scope.kind === "audiences" &&
    before.access.scope.audienceIds.includes(audienceId);
  let tokens = before.validTokens;
  if (!isOpenAlready) {
    const grant = await createAccessGrant(db, { albumId: target.albumId, audienceId });
    tokens = [...tokens, grant.token];
    await storeAccessTokens(target.albumId, tokens, grant.expiresAt);
  }
  await removeUnusableGrants(db, target.albumId);
  await removeEndedGuessWindows(db, target.albumId);

  // Someone trying another password is already on the screen it would lead to,
  // so when it opens nothing more, that has to be said
  const isAnotherPassword = before.access !== null;
  if (target.status === "found") {
    if (isAnotherPassword && !(await isPageVisibleTo(db, target.pageId, audienceId))) {
      return { status: "error", message: shortLinkCopy.anotherPassword.opensNoPage };
    }
    redirect(shortLinkPath(code.data));
  }
  if (isAnotherPassword) {
    const { access } = await findAccessByTokens(db, target.albumId, tokens);
    const visitorAlbum = access ? await loadVisitorAlbum(db, access) : null;
    if (visitorAlbum?.pages.length === 0) {
      return { status: "error", message: shortLinkCopy.anotherPassword.opensNoOthers };
    }
  }
  redirect(`${shortLinkPath(code.data)}/album`);
};

// Locks the album again on this device only
export const forgetDeviceAction = async (rawCode: string) => {
  const code = shortCodeSchema.safeParse(rawCode);
  if (!code.success) redirect("/");
  const target = await resolveShortLink(db, code.data, null);
  if (target.status === "found" || target.status === "page-deleted") {
    await deleteAccessGrants(db, target.albumId, await readAccessTokens(target.albumId));
    await clearAccessTokens(target.albumId);
  }
  redirect(shortLinkPath(code.data));
};
