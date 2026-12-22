import "server-only";
import { z } from "zod";
import { mp4BytesToCheck, mp4Info } from "@/lib/mp4";
import type { PhotoSize } from "@/lib/photo";
import { photoLongEdge, photoSizes } from "@/lib/photo";
import { maxVideoBytes, maxVideoDurationMs, videoPartSizes } from "@/lib/video";
import type { Database } from "@/server/db/client";
import { isDemoUser } from "@/server/demo/is-demo-user";
import type { AlbumMembership } from "@/server/members/membership";
import { removeItemFiles } from "@/server/storage/file-deletes";
import { newStorageKey, photoFileKey, videoFileKey } from "@/server/storage/photo-files";
import type { PhotoStorage, SignedUpload } from "@/server/storage/photo-storage";
import type { MediaItem } from "./queries";
import { createPendingItem, deleteItem, findItem, markItemReady } from "./queries";
import { photoBytesSchema, photoFilesAreValid, signPhotoUploads, takenOnSchema } from "./uploads";

// The upload flow for videos (ADR 0006): like a photo's, but the video itself
// goes up in parts, next to a poster stored like a photo.

const videoBytesSchema = z.number().int().positive();

// What the browser says about the files it made. The poster has the video's
// own size.
export const videoUploadRequestSchema = z
  .object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    durationMs: z.number().int().positive().max(maxVideoDurationMs),
    posterBytes: photoBytesSchema,
    videoBytes: videoBytesSchema,
    takenOn: takenOnSchema,
  })
  // At most 720p, the size of a photo's medium version (ADR 0006)
  .refine(({ width, height }) => Math.max(width, height) <= photoLongEdge.medium, {
    message: "The video is bigger than it should be",
  })
  .refine(({ videoBytes, durationMs }) => videoBytes <= maxVideoBytes(durationMs), {
    message: "The video file is too big for its duration",
  });

export type VideoUploadRequest = z.infer<typeof videoUploadRequestSchema>;

// A part still to send: its number, where it starts in the file and its size
export type PartUpload = SignedUpload & { number: number; start: number; bytes: number };

export type StartVideoUploadResult =
  | {
      status: "started";
      itemId: string;
      poster: Record<PhotoSize, SignedUpload>;
      parts: PartUpload[];
    }
  | { status: "invalid" | "page-not-found" | "page-full" | "over-quota" | "demo" };

export const startVideoUpload = async (
  db: Database,
  storage: PhotoStorage,
  membership: AlbumMembership,
  pageId: string,
  input: unknown,
): Promise<StartVideoUploadResult> => {
  // Anyone can sign in to the demo, so it can't fill the storage
  if (await isDemoUser(db, membership.userId)) return { status: "demo" };
  const request = videoUploadRequestSchema.safeParse(input);
  if (!request.success) return { status: "invalid" };
  const { width, height, durationMs, posterBytes, videoBytes, takenOn } = request.data;

  const storageKey = newStorageKey();
  const created = await createPendingItem(db, membership, pageId, {
    storageKey,
    width,
    height,
    durationMs,
    bytes: posterBytes.thumb + posterBytes.medium + posterBytes.large + videoBytes,
    takenOn,
  });
  if (created.status !== "created") return { status: created.status };

  await storage.startParts(videoFileKey(storageKey));
  return {
    status: "started",
    itemId: created.item.id,
    poster: await signPhotoUploads(storage, storageKey, posterBytes),
    parts: (await signMissingParts(storage, storageKey, videoBytes)) ?? [],
  };
};

const signMissingParts = async (
  storage: PhotoStorage,
  storageKey: string,
  videoBytes: number,
): Promise<PartUpload[] | null> => {
  const fileKey = videoFileKey(storageKey);
  const upload = await storage.findParts(fileKey);
  if (!upload) return null;
  const arrived = new Map(upload.parts.map((part) => [part.number, part.bytes]));
  let start = 0;
  const parts = videoPartSizes(videoBytes).map((bytes, index) => {
    const part = { number: index + 1, start, bytes };
    start += bytes;
    return part;
  });
  return Promise.all(
    parts
      .filter((part) => arrived.get(part.number) !== part.bytes)
      .map(async (part) => ({
        ...part,
        ...(await storage.signPart(fileKey, upload.uploadId, part.number, part.bytes)),
      })),
  );
};

const findPendingVideo = async (db: Database, membership: AlbumMembership, itemId: string) => {
  const item = await findItem(db, membership, itemId);
  return item?.kind === "video" && item.status === "pending" ? item : null;
};

export type RenewVideoUploadResult =
  { status: "renewed"; parts: PartUpload[] } | { status: "invalid" | "not-found" };

// New links for the parts that haven't arrived. Links last ten minutes, and a
// long video on a slow connection takes longer (ADR 0021).
export const renewVideoUpload = async (
  db: Database,
  storage: PhotoStorage,
  membership: AlbumMembership,
  itemId: string,
  input: unknown,
): Promise<RenewVideoUploadResult> => {
  const item = await findPendingVideo(db, membership, itemId);
  if (!item) return { status: "not-found" };
  // The item only holds the total with its poster. This can't go past it, and
  // finishing checks the exact size.
  const videoBytes = videoBytesSchema.max(item.bytes).safeParse(input);
  if (!videoBytes.success) return { status: "invalid" };
  const parts = await signMissingParts(storage, item.storageKey, videoBytes.data);
  return parts ? { status: "renewed", parts } : { status: "not-found" };
};

// "incomplete" means parts are missing: renew their links and try again
export type FinishVideoUploadResult = {
  status: "ready" | "incomplete" | "rejected" | "not-found";
};

// Removes a video that was cancelled or couldn't be sent, so it doesn't hold
// storage until the daily cleanup. That cleanup removes the parts that had
// arrived (ADR 0021).
export const cancelVideoUpload = async (
  db: Database,
  storage: PhotoStorage,
  membership: AlbumMembership,
  itemId: string,
): Promise<void> => {
  const item = await findPendingVideo(db, membership, itemId);
  const deleted = item && (await deleteItem(db, membership, item.id));
  if (deleted) await removeItemFiles(db, storage, [deleted.storageKey]);
};

// Joins the parts and checks the result without decoding it (ADR 0006). A
// video that fails is deleted with its files.
export const finishVideoUpload = async (
  db: Database,
  storage: PhotoStorage,
  membership: AlbumMembership,
  itemId: string,
): Promise<FinishVideoUploadResult> => {
  const item = await findPendingVideo(db, membership, itemId);
  if (!item) return { status: "not-found" };

  const result = await checkVideoFiles(storage, item);
  if (result === "incomplete") return { status: "incomplete" };
  if (result === "valid") {
    return (await markItemReady(db, membership, item.id))
      ? { status: "ready" }
      : { status: "not-found" };
  }
  const deleted = await deleteItem(db, membership, item.id);
  if (deleted) await removeItemFiles(db, storage, [deleted.storageKey]);
  return { status: "rejected" };
};

const checkVideoFiles = async (
  storage: PhotoStorage,
  item: MediaItem,
): Promise<"valid" | "invalid" | "incomplete"> => {
  if (!(await photoFilesAreValid(storage, item))) return "invalid";
  const posterSizes = await Promise.all(
    photoSizes.map((size) => storage.fileSize(photoFileKey(item.storageKey, size))),
  );
  // What's left of the declared total, which counted against the quota
  const videoBytes = item.bytes - posterSizes.reduce<number>((sum, size) => sum + (size ?? 0), 0);

  const fileKey = videoFileKey(item.storageKey);
  // Already joined when an earlier answer got lost on its way to the browser
  if ((await storage.fileSize(fileKey)) === null) {
    const upload = await storage.findParts(fileKey);
    const expected = videoPartSizes(videoBytes);
    const hasAllParts =
      upload?.parts.length === expected.length &&
      upload.parts.every(
        (part, index) => part.number === index + 1 && part.bytes === expected[index],
      );
    if (!hasAllParts) return "incomplete";
    await storage.completeParts(fileKey, upload);
  }
  if ((await storage.fileSize(fileKey)) !== videoBytes) return "invalid";

  const info = await readVideoInfo(storage, fileKey, videoBytes);
  return info !== null &&
    !info.hasMetadata &&
    info.width === item.width &&
    info.height === item.height &&
    info.durationMs <= maxVideoDurationMs &&
    Math.abs(info.durationMs - (item.durationMs ?? 0)) <= durationToleranceMs
    ? "valid"
    : "invalid";
};

// Sound and pictures rarely end at the same moment, so browsers and files
// can disagree a little about how long a video is
const durationToleranceMs = 1000;

// The description of a 10-minute video takes a few hundred kilobytes
const firstReadBytes = 64 * 1024;
const maxDescriptionBytes = 4 * 1024 * 1024;

const readVideoInfo = async (storage: PhotoStorage, fileKey: string, fileBytes: number) => {
  const start = await storage.readStart(fileKey, firstReadBytes);
  const needed = start && mp4BytesToCheck(start);
  if (!needed || needed > maxDescriptionBytes) return null;
  const bytes = needed <= start.length ? start : await storage.readStart(fileKey, needed);
  return bytes && mp4Info(bytes, fileBytes);
};
