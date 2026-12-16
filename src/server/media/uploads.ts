import "server-only";
import { z } from "zod";
import { jpegInfo } from "@/lib/jpeg";
import type { PhotoSize } from "@/lib/photo";
import { maxStoredBytes, photoLongEdge, photoSizes, scaledSize } from "@/lib/photo";
import type { Database } from "@/server/db/client";
import { isDemoUser } from "@/server/demo/is-demo-user";
import type { AlbumMembership } from "@/server/members/membership";
import { removeItemFiles } from "@/server/storage/file-deletes";
import { newStorageKey, photoFileKey } from "@/server/storage/photo-files";
import type { PhotoStorage, SignedUpload } from "@/server/storage/photo-storage";
import type { MediaItem } from "./queries";
import { createPendingItem, deleteItem, findItem, markItemReady } from "./queries";

// The upload flow from ADR 0005: the browser asks to add a photo, uploads its
// three files with signed links, then asks the server to check them. Only
// then is the photo shown to anyone.

export const takenOnSchema = z.iso.date().nullable();

// A photo's three files, or a video's poster
export const photoBytesSchema = z.object({
  thumb: z.number().int().positive().max(maxStoredBytes.thumb),
  medium: z.number().int().positive().max(maxStoredBytes.medium),
  large: z.number().int().positive().max(maxStoredBytes.large),
});

// What the browser says about the files it made. Parsed here, at the
// boundary, so nothing else trusts it unchecked.
export const uploadRequestSchema = z
  .object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    bytes: photoBytesSchema,
    takenOn: takenOnSchema,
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
  const created = await createPendingItem(db, membership, pageId, {
    storageKey,
    width,
    height,
    bytes: bytes.thumb + bytes.medium + bytes.large,
    takenOn,
  });
  if (created.status !== "created") return { status: created.status };

  return {
    status: "started",
    photoId: created.item.id,
    uploads: await signPhotoUploads(storage, storageKey, bytes),
  };
};

export const signPhotoUploads = async (
  storage: PhotoStorage,
  storageKey: string,
  bytes: Record<PhotoSize, number>,
) => {
  const entries = await Promise.all(
    photoSizes.map(
      async (size) =>
        [size, await storage.signUpload(photoFileKey(storageKey, size), bytes[size])] as const,
    ),
  );
  return Object.fromEntries(entries) as Record<PhotoSize, SignedUpload>;
};

// Enough to reach the frame header of a JPEG with no metadata, which is
// within the first kilobyte of what browsers make
const headerBytes = 64 * 1024;

export type FinishUploadResult = { status: "ready" | "rejected" | "not-found" };

// Checks each stored JPEG without decoding it (ADR 0005): of the size the
// item was declared with, with no metadata. The exact byte size was already
// enforced by the signed upload link.
export const photoFilesAreValid = async (storage: PhotoStorage, item: MediaItem) => {
  const checks = await Promise.all(
    photoSizes.map(async (size) => {
      const start = await storage.readStart(photoFileKey(item.storageKey, size), headerBytes);
      const info = start && jpegInfo(start);
      const expected = scaledSize(item, size);
      return (
        info !== null &&
        !info.hasMetadata &&
        info.width === expected.width &&
        info.height === expected.height
      );
    }),
  );
  return checks.every(Boolean);
};

// A photo that fails the checks is deleted with its files
export const finishUpload = async (
  db: Database,
  storage: PhotoStorage,
  membership: AlbumMembership,
  photoId: string,
): Promise<FinishUploadResult> => {
  const photo = await findItem(db, membership, photoId);
  // A video has more to check, so it can't be finished as a photo
  if (photo?.kind !== "photo" || photo.status !== "pending") return { status: "not-found" };

  if (await photoFilesAreValid(storage, photo)) {
    return (await markItemReady(db, membership, photo.id))
      ? { status: "ready" }
      : { status: "not-found" };
  }

  const deleted = await deleteItem(db, membership, photo.id);
  if (deleted) await removeItemFiles(db, storage, [deleted.storageKey]);
  return { status: "rejected" };
};
