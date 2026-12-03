"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SharingOutcome } from "@/content/sharing";
import { removeAlbumPassword, setAlbumPassword } from "@/server/access/album-password";
import { revokeAccessGrants } from "@/server/access/grants";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findOwnership } from "@/server/members/membership";
import { parseAlbumPasswordForm, readFormValues } from "../../form-schemas";
import type { FormState } from "../../form-state";

// Each action checks that the person owns the album, and goes through
// queries that need that proof, so editors and strangers can't change who
// sees the album (ADR 0004, ADR 0010)

const ownershipOf = async (albumId: string) => {
  const { userId } = await requireUser();
  const ownership = await findOwnership(db, userId, albumId);
  if (!ownership) redirect("/albums");
  return ownership;
};

const finish = (albumId: string, outcome: SharingOutcome) => {
  revalidatePath(`/albums/${albumId}`);
  redirect(`/albums/${albumId}/sharing?done=${outcome}`);
};

export const setAlbumPasswordAction = async (
  albumId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> => {
  const ownership = await ownershipOf(albumId);
  const parsed = parseAlbumPasswordForm(readFormValues(formData));
  // The password is never sent back to the browser, even to refill the form
  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted field.",
      fieldErrors: parsed.fieldErrors,
      values: {},
    };
  }
  await setAlbumPassword(db, ownership, parsed.data.password);
  finish(albumId, "password-set");
  return { status: "idle" };
};

export const removeAlbumPasswordAction = async (albumId: string) => {
  await removeAlbumPassword(db, await ownershipOf(albumId));
  finish(albumId, "password-removed");
};

export const signOutVisitorsAction = async (albumId: string) => {
  await revokeAccessGrants(db, await ownershipOf(albumId));
  finish(albumId, "signed-out");
};
