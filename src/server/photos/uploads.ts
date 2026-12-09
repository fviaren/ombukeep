import "server-only";
import { z } from "zod";
import { jpegInfo } from "@/lib/jpeg";
import type { PhotoSize } from "@/lib/photo";
import { maxStoredBytes, photoLongEdge, photoSizes, scaledSize } from "@/lib/photo";
import type { Database } from "@/server/db/client";
import { isDemoUser } from "@/server/demo/is-demo-user";
import type { AlbumMembership } from "@/server/members/membership";
import { removePhotoFiles } from "@/server/storage/file-deletes";
import { newStorageKey, photoFileKey } from "@/server/storage/photo-files";
import type { PhotoStorage, SignedUpload } from "@/server/storage/photo-storage";
import { createPendingPhoto, deletePhoto, findPhoto, markPhotoReady } from "./queries";

// The upload flow from ADR 0005: the browser asks to add a photo, uploads its
// three files with signed links, then asks the server to check them. Only
// then is the photo shown to anyone.

const isoDate = z.iso.date();

// What the browser says about the files it made. Parsed here, at the
// boundary, so nothing else trusts it unchecked.
export const uploadRequestSchema = z
  .object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    bytes: z.object({
      thumb: z.number().int().positive().max(maxStoredBytes.thumb),
      medium: z.number().int().positive().max(maxStoredBytes.medium),
      large: z.number().int().positive().max(maxStoredBytes.large),
    }),
    takenOn: isoDate.nullable(),
  })
  .refine((request) => Math.max(request.width, request.height) <= photoLongEdge.large, {
    message: "The large version is bigger than it should be",
  });

export type UploadRequest = z.infer<typeof uploadRequestSchema>;

export type StartUploadResult =
  | { status: "started"; photoId: string; uploads: Record<PhotoSize, SignedUpload> }
  | { status: "invalid" | "page-not-found" | "page-full" | "over-quota" | "demo" };

export const startUpload = async (
  db: Database,
  storage: PhotoStorage,
  membership: AlbumMembership,
  pageId: string,
  input: unknown,
): Promise<StartUploadResult> => {
  // Anyone can sign in to the demo, so it can't fill the storage
  if (await isDemoUser(db, membership.userId)) return { status: "demo" };
  const request = uploadRequestSchema.safeParse(input);
  if (!request.success) return { status: "invalid" };
  const { width, height, bytes, takenOn } = request.data;

  const storageKey = newStorageKey();
  const created = await createPendingPhoto(db, membership, pageId, {
    storageKey,
    width,
    height,
    bytes: bytes.thumb + bytes.medium + bytes.large,
    takenOn,
  });
  if (created.status !== "created") return { status: created.status };

  const entries = await Promise.all(
    photoSizes.map(
      async (size) =>
        [size, await storage.signUpload(photoFileKey(storageKey, size), bytes[size])] as const,
    ),
  );
  return {
    status: "started",
    photoId: created.photo.id,
    uploads: Object.fromEntries(entries) as Record<PhotoSize, SignedUpload>,
  };
};

// Enough to reach the frame header of a JPEG with no metadata, which is
// within the first kilobyte of what browsers make
const headerBytes = 64 * 1024;

export type FinishUploadResult = { status: "ready" | "rejected" | "not-found" };

// Checks each stored file without decoding it (ADR 0005): a JPEG, of the
// size the photo was declared with, with no metadata. The exact byte size was
// already enforced by the signed upload link. A photo that fails is deleted
// with its files.
export const finishUpload = async (
  db: Database,
  storage: PhotoStorage,
  membership: AlbumMembership,
  photoId: string,
): Promise<FinishUploadResult> => {
  const photo = await findPhoto(db, membership, photoId);
  if (!photo || photo.status !== "pending") return { status: "not-found" };

  const checks = await Promise.all(
    photoSizes.map(async (size) => {
      const start = await storage.readStart(photoFileKey(photo.storageKey, size), headerBytes);
      const info = start && jpegInfo(start);
      const expected = scaledSize(photo, size);
      return (
        info !== null &&
        !info.hasMetadata &&
        info.width === expected.width &&
        info.height === expected.height
      );
    }),
  );

  if (checks.every(Boolean)) {
    return (await markPhotoReady(db, membership, photo.id))
      ? { status: "ready" }
      : { status: "not-found" };
  }

  const deleted = await deletePhoto(db, membership, photo.id);
  if (deleted) await removePhotoFiles(db, storage, [deleted.storageKey]);
  return { status: "rejected" };
};
