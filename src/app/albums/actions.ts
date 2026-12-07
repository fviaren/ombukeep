"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAlbum, deleteAlbum, updateAlbum } from "@/server/albums/queries";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findMembership, findOwnership } from "@/server/members/membership";
import type { MoveDirection } from "@/server/pages/queries";
import { createPage, deletePage, movePage, updatePage } from "@/server/pages/queries";
import { removePhotoFiles } from "@/server/storage/file-deletes";
import { photoStorage } from "@/server/storage/storage";
import { parseAlbumForm, parsePageForm, readFormValues, readPageFormValues } from "./form-schemas";
import type { FormState } from "./form-state";

// Every action checks the session and the person's role in the album itself,
// and goes through queries that need that proof, so a forged request can't
// touch an album the person doesn't belong to (ADR 0004, ADR 0010).

const membershipOf = async (albumId: string) => {
  const { userId } = await requireUser();
  return findMembership(db, userId, albumId);
};

const invalid = (
  fieldErrors: Partial<Record<string, string>>,
  values: Record<string, string>,
): FormState => ({
  status: "error",
  message: "Check the highlighted fields.",
  fieldErrors,
  values,
});

const notFound = (values: Record<string, string>): FormState => ({
  status: "error",
  message: "This album or page no longer exists.",
  fieldErrors: {},
  values,
});

export const createAlbumAction = async (_previous: FormState, formData: FormData) => {
  const { userId } = await requireUser();
  const values = readFormValues(formData);
  const parsed = parseAlbumForm(values);
  if (!parsed.success) return invalid(parsed.fieldErrors, values);

  const { album } = await createAlbum(db, userId, parsed.data);
  revalidatePath("/albums");
  redirect(`/albums/${album.id}`);
};

export const updateAlbumAction = async (
  albumId: string,
  _previous: FormState,
  formData: FormData,
) => {
  const membership = await membershipOf(albumId);
  const values = readFormValues(formData);
  if (!membership) return notFound(values);
  const parsed = parseAlbumForm(values);
  if (!parsed.success) return invalid(parsed.fieldErrors, values);

  const album = await updateAlbum(db, membership, parsed.data);
  if (!album) return notFound(values);
  revalidatePath("/albums");
  redirect(`/albums/${album.id}`);
};

export const deleteAlbumAction = async (albumId: string) => {
  const { userId } = await requireUser();
  const ownership = await findOwnership(db, userId, albumId);
  const deleted = ownership ? await deleteAlbum(db, ownership) : null;
  if (deleted) await removePhotoFiles(db, photoStorage, deleted.storageKeys);
  revalidatePath("/albums");
  redirect("/albums");
};

export const createPageAction = async (
  albumId: string,
  _previous: FormState,
  formData: FormData,
) => {
  const membership = await membershipOf(albumId);
  const values = readPageFormValues(formData);
  if (!membership) return notFound(values);
  const parsed = parsePageForm(values);
  if (!parsed.success) return invalid(parsed.fieldErrors, values);

  await createPage(db, membership, parsed.data);
  revalidatePath(`/albums/${albumId}`);
  redirect(`/albums/${albumId}`);
};

export const updatePageAction = async (
  albumId: string,
  pageId: string,
  _previous: FormState,
  formData: FormData,
) => {
  const membership = await membershipOf(albumId);
  const values = readPageFormValues(formData);
  if (!membership) return notFound(values);
  const parsed = parsePageForm(values);
  if (!parsed.success) return invalid(parsed.fieldErrors, values);

  const page = await updatePage(db, membership, pageId, parsed.data);
  if (!page) return notFound(values);
  revalidatePath(`/albums/${page.albumId}`);
  redirect(`/albums/${page.albumId}`);
};

export const deletePageAction = async (albumId: string, pageId: string) => {
  const membership = await membershipOf(albumId);
  const deleted = membership ? await deletePage(db, membership, pageId) : null;
  if (deleted) await removePhotoFiles(db, photoStorage, deleted.storageKeys);
  revalidatePath(`/albums/${albumId}`);
  redirect(`/albums/${albumId}`);
};

export type MoveAnnouncement = { message: string };

export const movePageAction = async (
  albumId: string,
  pageId: string,
  pageTitle: string,
  direction: MoveDirection,
): Promise<MoveAnnouncement> => {
  const membership = await membershipOf(albumId);
  const result = membership
    ? await movePage(db, membership, pageId, direction)
    : ({ status: "not-found" } as const);
  revalidatePath(`/albums/${albumId}`);
  switch (result.status) {
    case "moved":
      return {
        message: `Moved “${pageTitle}” to position ${result.position} of ${result.total}.`,
      };
    case "at-edge":
      return { message: `“${pageTitle}” is already ${direction === "up" ? "first" : "last"}.` };
    case "not-found":
      return { message: "This page no longer exists." };
  }
};
