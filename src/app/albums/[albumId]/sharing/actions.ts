"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SharingOutcome } from "@/content/sharing";
import { removeAlbumPassword, setAlbumPassword } from "@/server/access/album-password";
import { revokeAccessGrants } from "@/server/access/grants";
import { requireOwner } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { parseAlbumPasswordForm, readFormValues } from "../../form-schemas";
import type { FormState } from "../../form-state";

// Each action checks the session and goes through owner-scoped queries, so
// nobody can change sharing on someone else's album (ADR 0004)

const finish = (albumId: string, outcome: SharingOutcome) => {
  revalidatePath(`/albums/${albumId}`);
  redirect(`/albums/${albumId}/sharing?done=${outcome}`);
};

export const setAlbumPasswordAction = async (
  albumId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> => {
  const { ownerId } = await requireOwner();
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
  if (!(await setAlbumPassword(db, ownerId, albumId, parsed.data.password))) redirect("/albums");
  finish(albumId, "password-set");
  return { status: "idle" };
};

export const removeAlbumPasswordAction = async (albumId: string) => {
  const { ownerId } = await requireOwner();
  if (!(await removeAlbumPassword(db, ownerId, albumId))) redirect("/albums");
  finish(albumId, "password-removed");
};

export const signOutVisitorsAction = async (albumId: string) => {
  const { ownerId } = await requireOwner();
  if (!(await revokeAccessGrants(db, ownerId, albumId))) redirect("/albums");
  finish(albumId, "signed-out");
};
