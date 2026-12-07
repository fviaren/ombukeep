"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findMembership } from "@/server/members/membership";
import type { FinishUploadResult, StartUploadResult } from "@/server/photos/uploads";
import { finishUpload, startUpload } from "@/server/photos/uploads";
import { photoStorage } from "@/server/storage/storage";

// Each call checks the session and the person's role in the album itself
// (ADR 0004, ADR 0010). The request is untrusted and parsed by startUpload.

export const startPhotoUploadAction = async (
  albumId: string,
  pageId: string,
  request: unknown,
): Promise<StartUploadResult> => {
  const { userId } = await requireUser();
  const membership = await findMembership(db, userId, albumId);
  if (!membership) return { status: "page-not-found" };
  return startUpload(db, photoStorage, membership, pageId, request);
};

export const finishPhotoUploadAction = async (
  albumId: string,
  pageId: string,
  photoId: string,
): Promise<FinishUploadResult> => {
  const { userId } = await requireUser();
  const membership = await findMembership(db, userId, albumId);
  if (!membership) return { status: "not-found" };
  const result = await finishUpload(db, photoStorage, membership, photoId);
  if (result.status === "ready") revalidatePath(`/albums/${albumId}/pages/${pageId}`);
  return result;
};
