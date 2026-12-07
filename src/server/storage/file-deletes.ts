import "server-only";
import { asc, inArray } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { pendingFileDeletes } from "@/server/db/schema";
import { allPhotoFileKeys } from "./photo-files";
import type { PhotoStorage } from "./photo-storage";

// Removes the files of photos whose rows are already deleted (ADR 0005). If
// storage can't be reached, they're noted for the daily cleanup to retry
// (ADR 0016) instead of failing what the person asked for.
export const removePhotoFiles = async (
  db: Database,
  storage: PhotoStorage,
  storageKeys: readonly string[],
) => {
  if (storageKeys.length === 0) return;
  try {
    await storage.deleteFiles(storageKeys.flatMap(allPhotoFileKeys));
  } catch (error) {
    console.error("Photo files weren't deleted; the daily cleanup will retry", error);
    await db
      .insert(pendingFileDeletes)
      .values(storageKeys.map((storageKey) => ({ storageKey })))
      .onConflictDoNothing();
  }
};

// Run by the daily cleanup. Entries stay until their files are gone.
export const retryPendingFileDeletes = async (
  db: Database,
  storage: PhotoStorage,
  batchSize = 200,
) => {
  const pending = await db
    .select({ storageKey: pendingFileDeletes.storageKey })
    .from(pendingFileDeletes)
    .orderBy(asc(pendingFileDeletes.createdAt))
    .limit(batchSize);
  const storageKeys = pending.map((row) => row.storageKey);
  if (storageKeys.length === 0) return { deleted: 0, failed: false };
  try {
    await storage.deleteFiles(storageKeys.flatMap(allPhotoFileKeys));
  } catch (error) {
    console.error("Photo files still couldn't be deleted", error);
    return { deleted: 0, failed: true };
  }
  await db.delete(pendingFileDeletes).where(inArray(pendingFileDeletes.storageKey, storageKeys));
  return { deleted: storageKeys.length, failed: false };
};
