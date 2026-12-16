import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { PhotoSize } from "@/lib/photo";
import { photoSizes } from "@/lib/photo";

// Files live under a random folder per photo (ADR 0005), so a path never
// contains a name, title or date and can't be guessed:
// photos/<random id>/large.jpg
export const newStorageKey = () => `photos/${randomUUID()}`;

const uuidPattern = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

const videoFileName = "video.mp4";

// Only paths of this exact shape are ever signed or served, which also rules
// out "../" and anything else outside the photos folder
export const mediaFileKeySchema = z
  .string()
  .regex(new RegExp(`^photos/${uuidPattern}/((${photoSizes.join("|")})\\.jpg|video\\.mp4)$`));

export const photoFileKey = (storageKey: string, size: PhotoSize) => `${storageKey}/${size}.jpg`;

// A video's own file. Its poster is stored next to it, in the same three
// sizes as a photo (ADR 0021).
export const videoFileKey = (storageKey: string) => `${storageKey}/${videoFileName}`;

export const isVideoFileKey = (fileKey: string) => fileKey.endsWith(`/${videoFileName}`);

// Everything that can be in an item's folder, for deleting it. Photos have no
// video file, and missing files count as deleted.
export const allMediaFileKeys = (storageKey: string) => [
  ...photoSizes.map((size) => photoFileKey(storageKey, size)),
  videoFileKey(storageKey),
];
