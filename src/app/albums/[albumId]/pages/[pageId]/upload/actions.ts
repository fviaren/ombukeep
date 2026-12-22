"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findMembership } from "@/server/members/membership";
import type { FinishUploadResult, StartUploadResult } from "@/server/media/uploads";
import { finishUpload, startUpload } from "@/server/media/uploads";
import type {
  FinishVideoUploadResult,
  RenewVideoUploadResult,
  StartVideoUploadResult,
} from "@/server/media/video-uploads";
import {
  cancelVideoUpload,
  finishVideoUpload,
  renewVideoUpload,
  startVideoUpload,
} from "@/server/media/video-uploads";
import { photoStorage } from "@/server/storage/storage";

// Each call checks the session and the person's role in the album itself
// (ADR 0004, ADR 0010). The request is untrusted and parsed by
// the functions called here.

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

export const startVideoUploadAction = async (
  albumId: string,
  pageId: string,
  request: unknown,
): Promise<StartVideoUploadResult> => {
  const { userId } = await requireUser();
  const membership = await findMembership(db, userId, albumId);
  if (!membership) return { status: "page-not-found" };
  return startVideoUpload(db, photoStorage, membership, pageId, request);
};

export const renewVideoUploadAction = async (
  albumId: string,
  itemId: string,
  videoBytes: unknown,
): Promise<RenewVideoUploadResult> => {
  const { userId } = await requireUser();
  const membership = await findMembership(db, userId, albumId);
  if (!membership) return { status: "not-found" };
  return renewVideoUpload(db, photoStorage, membership, itemId, videoBytes);
};

export const finishVideoUploadAction = async (
  albumId: string,
  pageId: string,
  itemId: string,
): Promise<FinishVideoUploadResult> => {
  const { userId } = await requireUser();
  const membership = await findMembership(db, userId, albumId);
  if (!membership) return { status: "not-found" };
  const result = await finishVideoUpload(db, photoStorage, membership, itemId);
  if (result.status === "ready") revalidatePath(`/albums/${albumId}/pages/${pageId}`);
  return result;
};

export const cancelVideoUploadAction = async (albumId: string, itemId: string): Promise<void> => {
  const { userId } = await requireUser();
  const membership = await findMembership(db, userId, albumId);
  if (membership) await cancelVideoUpload(db, photoStorage, membership, itemId);
};
