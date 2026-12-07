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

// Only paths of this exact shape are ever signed or served, which also rules
// out "../" and anything else outside the photos folder
export const photoFileKeySchema = z
  .string()
  .regex(new RegExp(`^photos/${uuidPattern}/(${photoSizes.join("|")})\\.jpg$`));

export const photoFileKey = (storageKey: string, size: PhotoSize) => `${storageKey}/${size}.jpg`;

export const allPhotoFileKeys = (storageKey: string) =>
  photoSizes.map((size) => photoFileKey(storageKey, size));
