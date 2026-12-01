"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAlbum, deleteAlbum, updateAlbum } from "@/server/albums/queries";
import { requireOwner } from "@/server/auth/session";
import { db } from "@/server/db/client";
import type { MoveDirection } from "@/server/pages/queries";
import { createPage, deletePage, movePage, updatePage } from "@/server/pages/queries";
import { parseAlbumForm, parsePageForm, readFormValues } from "./form-schemas";
import type { FormState } from "./form-state";

// Every action checks the session itself and goes through the owner-scoped
// queries, so a forged request can't touch another owner's data (ADR 0004).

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
  const { ownerId } = await requireOwner();
  const values = readFormValues(formData);
  const parsed = parseAlbumForm(values);
  if (!parsed.success) return invalid(parsed.fieldErrors, values);

  const album = await createAlbum(db, ownerId, parsed.data);
  revalidatePath("/albums");
  redirect(`/albums/${album.id}`);
};

export const updateAlbumAction = async (
  albumId: string,
  _previous: FormState,
  formData: FormData,
) => {
  const { ownerId } = await requireOwner();
  const values = readFormValues(formData);
  const parsed = parseAlbumForm(values);
  if (!parsed.success) return invalid(parsed.fieldErrors, values);

  const album = await updateAlbum(db, ownerId, albumId, parsed.data);
  if (!album) return notFound(values);
  revalidatePath("/albums");
  redirect(`/albums/${album.id}`);
};

export const deleteAlbumAction = async (albumId: string) => {
  const { ownerId } = await requireOwner();
  await deleteAlbum(db, ownerId, albumId);
  revalidatePath("/albums");
  redirect("/albums");
};

export const createPageAction = async (
  albumId: string,
  _previous: FormState,
  formData: FormData,
) => {
  const { ownerId } = await requireOwner();
  const values = readFormValues(formData);
  const parsed = parsePageForm(values);
  if (!parsed.success) return invalid(parsed.fieldErrors, values);

  const page = await createPage(db, ownerId, albumId, parsed.data);
  if (!page) return notFound(values);
  revalidatePath(`/albums/${albumId}`);
  redirect(`/albums/${albumId}`);
};

export const updatePageAction = async (
  albumId: string,
  pageId: string,
  _previous: FormState,
  formData: FormData,
) => {
  const { ownerId } = await requireOwner();
  const values = readFormValues(formData);
  const parsed = parsePageForm(values);
  if (!parsed.success) return invalid(parsed.fieldErrors, values);

  const page = await updatePage(db, ownerId, pageId, parsed.data);
  if (!page) return notFound(values);
  revalidatePath(`/albums/${page.albumId}`);
  redirect(`/albums/${page.albumId}`);
};

export const deletePageAction = async (albumId: string, pageId: string) => {
  const { ownerId } = await requireOwner();
  await deletePage(db, ownerId, pageId);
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
  const { ownerId } = await requireOwner();
  const result = await movePage(db, ownerId, pageId, direction);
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
