"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/app/albums/form-state";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findMembership } from "@/server/members/membership";
import {
  deletePhoto,
  listPhotos,
  movePhoto,
  setPageCover,
  updatePhotoDetails,
} from "@/server/photos/queries";
import { removePhotoFiles } from "@/server/storage/file-deletes";
import { photoStorage } from "@/server/storage/storage";
import { parsePhotoDetails, readPhotoDetailsValues } from "./details-form";

// Every action checks the session and the person's role in the album itself,
// and goes through queries that need that proof (ADR 0004, ADR 0010).

const membershipOf = async (albumId: string) => {
  const { userId } = await requireUser();
  return findMembership(db, userId, albumId);
};

const pageHrefOf = (albumId: string, pageId: string) => `/albums/${albumId}/pages/${pageId}`;

// The grid and the editor both show what changed
const refresh = (albumId: string, pageId: string) =>
  revalidatePath(pageHrefOf(albumId, pageId), "layout");

const gone = (values: Record<string, string>): FormState => ({
  status: "error",
  message: "This photo isn't on the page any more.",
  fieldErrors: {},
  values,
});

// Saves the description, caption and date. Previous and Next save too, then
// open that photo (ADR 0015).
export const savePhotoDetailsAction = async (
  albumId: string,
  pageId: string,
  photoId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> => {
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

  const saved = await updatePhotoDetails(db, membership, photoId, parsed.data);
  if (!saved || saved.pageId !== pageId) return gone(values);
  refresh(albumId, pageId);

  const photos = (await listPhotos(db, membership, pageId)) ?? [];
  const index = photos.findIndex((photo) => photo.id === photoId);
  const then = formData.get("then");
  const target =
    then === "previous" ? photos[index - 1] : then === "next" ? photos[index + 1] : undefined;
  const photosHref = `${pageHrefOf(albumId, pageId)}/photos`;
  redirect(target ? `${photosHref}/${target.id}` : `${photosHref}/${photoId}?saved=details`);
};

export const makePageCoverAction = async (albumId: string, pageId: string, photoId: string) => {
  const membership = await membershipOf(albumId);
  if (membership && (await setPageCover(db, membership, pageId, photoId))) {
    refresh(albumId, pageId);
    redirect(`${pageHrefOf(albumId, pageId)}/photos/${photoId}?saved=cover`);
  }
  redirect(pageHrefOf(albumId, pageId));
};

export const movePhotoAction = async (
  albumId: string,
  pageId: string,
  photoId: string,
  toPosition: number,
) => {
  const membership = await membershipOf(albumId);
  const moved = membership ? await movePhoto(db, membership, photoId, toPosition) : null;
  if (moved?.status === "moved") {
    refresh(albumId, pageId);
    redirect(`${pageHrefOf(albumId, pageId)}/photos/${photoId}?saved=moved`);
  }
  redirect(pageHrefOf(albumId, pageId));
};

// Deletes the photo and its files right away (ADR 0005). A page whose cover
// it was falls back to its first photo.
export const deletePhotoAction = async (albumId: string, pageId: string, photoId: string) => {
  const membership = await membershipOf(albumId);
  const deleted = membership ? await deletePhoto(db, membership, photoId) : null;
  if (membership && deleted) {
    await removePhotoFiles(db, photoStorage, [deleted.storageKey]);
    refresh(albumId, pageId);
  }
  redirect(pageHrefOf(albumId, pageId));
};
