"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SharingOutcome } from "@/content/sharing";
import { sharingCopy } from "@/content/sharing";
import type { AudienceChange } from "@/server/access/audiences";
import {
  changeAudiencePassword,
  createAudience,
  deleteAudience,
  removeEveryonePassword,
  renameAudience,
  setEveryonePassword,
} from "@/server/access/audiences";
import { revokeAccessGrants } from "@/server/access/grants";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findOwnership } from "@/server/members/membership";
import {
  parseAlbumPasswordForm,
  parseAudienceForm,
  parseAudienceNameForm,
  readFormValues,
} from "../../form-schemas";
import type { FormState } from "../../form-state";

// Each action checks that the person owns the album, and goes through
// queries that need that proof, so editors and strangers can't change who
// sees the album (ADR 0004, ADR 0010, ADR 0011)

const ownershipOf = async (albumId: string) => {
  const { userId } = await requireUser();
  const ownership = await findOwnership(db, userId, albumId);
  if (!ownership) redirect("/albums");
  return ownership;
};

const finish = (albumId: string, outcome: SharingOutcome) => {
  revalidatePath(`/albums/${albumId}`, "layout");
  redirect(`/albums/${albumId}/sharing?done=${outcome}`);
};

// Passwords are never sent back to the browser, even to refill the form
const withoutPasswords = (values: Record<string, string>) =>
  Object.fromEntries(Object.entries(values).filter(([key]) => key !== "password"));

const invalid = (
  fieldErrors: Partial<Record<string, string>>,
  values: Record<string, string>,
): FormState => ({
  status: "error",
  message: "Check the highlighted fields.",
  fieldErrors,
  values: withoutPasswords(values),
});

// What went wrong, on the field it's about
const refused = (change: Exclude<AudienceChange, "done">, values: Record<string, string>) => {
  switch (change) {
    case "password-taken":
      return invalid({ password: sharingCopy.errors.passwordTaken }, values);
    case "name-taken":
      return invalid({ name: sharingCopy.errors.nameTaken }, values);
    case "limit":
    case "not-found":
      return {
        status: "error",
        message: change === "limit" ? sharingCopy.errors.limit : sharingCopy.errors.notFound,
        fieldErrors: {},
        values: withoutPasswords(values),
      } satisfies FormState;
  }
};

const finishOrRefuse = (
  albumId: string,
  change: AudienceChange,
  outcome: SharingOutcome,
  values: Record<string, string>,
): FormState => {
  if (change !== "done") return refused(change, values);
  finish(albumId, outcome);
  return { status: "idle" };
};

export const setAlbumPasswordAction = async (
  albumId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> => {
  const ownership = await ownershipOf(albumId);
  const values = readFormValues(formData);
  const parsed = parseAlbumPasswordForm(values);
  if (!parsed.success) return invalid(parsed.fieldErrors, values);
  const change = await setEveryonePassword(db, ownership, parsed.data.password);
  return finishOrRefuse(albumId, change, "password-set", values);
};

export const removeAlbumPasswordAction = async (albumId: string) => {
  await removeEveryonePassword(db, await ownershipOf(albumId));
  finish(albumId, "password-removed");
};

export const signOutVisitorsAction = async (albumId: string) => {
  await revokeAccessGrants(db, await ownershipOf(albumId));
  finish(albumId, "signed-out");
};

export const createAudienceAction = async (
  albumId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> => {
  const ownership = await ownershipOf(albumId);
  const values = readFormValues(formData);
  const parsed = parseAudienceForm(values);
  if (!parsed.success) return invalid(parsed.fieldErrors, values);
  const change = await createAudience(db, ownership, parsed.data);
  return finishOrRefuse(albumId, change, "audience-added", values);
};

export const renameAudienceAction = async (
  albumId: string,
  audienceId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> => {
  const ownership = await ownershipOf(albumId);
  const values = readFormValues(formData);
  const parsed = parseAudienceNameForm(values);
  if (!parsed.success) return invalid(parsed.fieldErrors, values);
  const change = await renameAudience(db, ownership, audienceId, parsed.data.name);
  return finishOrRefuse(albumId, change, "audience-renamed", values);
};

export const changeAudiencePasswordAction = async (
  albumId: string,
  audienceId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> => {
  const ownership = await ownershipOf(albumId);
  const values = readFormValues(formData);
  const parsed = parseAlbumPasswordForm(values);
  if (!parsed.success) return invalid(parsed.fieldErrors, values);
  const change = await changeAudiencePassword(db, ownership, audienceId, parsed.data.password);
  return finishOrRefuse(albumId, change, "audience-password-changed", values);
};

export const deleteAudienceAction = async (albumId: string, audienceId: string) => {
  await deleteAudience(db, await ownershipOf(albumId), audienceId);
  finish(albumId, "audience-deleted");
};
