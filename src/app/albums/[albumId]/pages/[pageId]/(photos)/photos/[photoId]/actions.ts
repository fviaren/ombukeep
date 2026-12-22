"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/app/albums/form-state";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findMembership } from "@/server/members/membership";
import {
  deleteItem,
  listItems,
  moveItem,
  setPageCover,
  updateItemDetails,
} from "@/server/media/queries";
import { removeItemFiles } from "@/server/storage/file-deletes";
import { photoStorage } from "@/server/storage/storage";
import { parsePhotoDetails, readPhotoDetailsValues } from "./details-form";

// Every action checks the session and the person's role in the album itself,
// and goes through queries that need that proof (ADR 0004, ADR 0010).

const membershipOf = async (albumId: string) => {
  const { userId } = await requireUser();
  return findMembership(db, userId, albumId);
};

const pageHrefOf = (albumId: string, pageId: string) => `/albums/${albumId}/pages/${pageId}`;

// What the editor's instant buttons send back, shown as a message that
// stays in place (no reload, so the screen doesn't jump)
export type InstantResult = { status: "done" | "failed"; message: string };

export type PhotoFormState = FormState | { status: "saved" } | { status: "unchanged" };

const notOnPage: InstantResult = {
  status: "failed",
  message: "It isn't on the page any more.",
};

// The grid and the editor both show what changed
const refresh = (albumId: string, pageId: string) =>
  revalidatePath(pageHrefOf(albumId, pageId), "layout");

const gone = (values: Record<string, string>): FormState => ({
  status: "error",
  message: "It isn't on the page any more.",
  fieldErrors: {},
  values,
});

// Saves the description, caption and date. Previous and Next save too, then
// open that photo (ADR 0015).
export const savePhotoDetailsAction = async (
  albumId: string,
  pageId: string,
  photoId: string,
  _previous: PhotoFormState,
  formData: FormData,
): Promise<PhotoFormState> => {
  const membership = await membershipOf(albumId);
  const values = readPhotoDetailsValues(formData);
  if (!membership) return gone(values);
  const parsed = parsePhotoDetails(values);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the fields below.",
      fieldErrors: parsed.fieldErrors,
      values,
    };
  }

  const photos = (await listItems(db, membership, pageId)) ?? [];
  const index = photos.findIndex((photo) => photo.id === photoId);
  const current = photos[index];
  if (!current) return gone(values);
  // Stepping through photos without changing anything shouldn't claim a save
  const isChanged =
    current.altText !== parsed.data.altText ||
    current.caption !== parsed.data.caption ||
    current.takenOn !== parsed.data.takenOn;
  if (isChanged) {
    const saved = await updateItemDetails(db, membership, photoId, parsed.data);
    if (!saved || saved.pageId !== pageId) return gone(values);
    refresh(albumId, pageId);
  }

  const then = formData.get("then");
  const target =
    then === "previous" ? photos[index - 1] : then === "next" ? photos[index + 1] : undefined;
  if (!target) return isChanged ? { status: "saved" } : { status: "unchanged" };
  // The next photo says which one was saved
  const photoHref = `${pageHrefOf(albumId, pageId)}/photos/${target.id}`;
  redirect(isChanged ? `${photoHref}?saved=${index + 1}` : photoHref);
};

export const makePageCoverAction = async (
  albumId: string,
  pageId: string,
  photoId: string,
): Promise<InstantResult> => {
  const membership = await membershipOf(albumId);
  if (!membership || !(await setPageCover(db, membership, pageId, photoId))) return notOnPage;
  refresh(albumId, pageId);
  return { status: "done", message: "This is now the page cover." };
};

export const movePhotoAction = async (
  albumId: string,
  pageId: string,
  photoId: string,
  toPosition: number,
): Promise<InstantResult> => {
  const membership = await membershipOf(albumId);
  const moved = membership ? await moveItem(db, membership, photoId, toPosition) : null;
  if (moved?.status !== "moved") return notOnPage;
  refresh(albumId, pageId);
  return { status: "done", message: `Moved to ${moved.position}.` };
};

// Deletes the photo and its files right away (ADR 0005). A page whose cover
// it was falls back to its first photo.
export const deletePhotoAction = async (albumId: string, pageId: string, photoId: string) => {
  const membership = await membershipOf(albumId);
  const deleted = membership ? await deleteItem(db, membership, photoId) : null;
  if (membership && deleted) {
    await removeItemFiles(db, photoStorage, [deleted.storageKey]);
    refresh(albumId, pageId);
  }
  // Without the editor the page is much shorter, so staying put would leave
  // the person at the QR code under the photos
  redirect(`${pageHrefOf(albumId, pageId)}#photos-heading`);
};
