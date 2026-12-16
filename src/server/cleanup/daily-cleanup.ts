import "server-only";
import { and, eq, lt } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { mediaItems } from "@/server/db/schema";
import { resetDemoAlbums } from "@/server/demo/demo-albums";
import { removeItemFiles, retryPendingFileDeletes } from "@/server/storage/file-deletes";
import type { PhotoStorage } from "@/server/storage/photo-storage";

const dayMs = 24 * 60 * 60 * 1000;

// An upload is finished within minutes; one still pending after a day was
// abandoned (a closed tab, a lost connection), so it goes with its files
// (ADR 0013)
export const removeAbandonedUploads = async (db: Database, storage: PhotoStorage, now: Date) => {
  const abandoned = await db
    .delete(mediaItems)
    .where(
      and(
        eq(mediaItems.status, "pending"),
        lt(mediaItems.createdAt, new Date(now.getTime() - dayMs)),
      ),
    )
    .returning();
  await removeItemFiles(
    db,
    storage,
    abandoned.map((photo) => photo.storageKey),
  );
  return abandoned.length;
};

// Parts of videos that were never joined. Storage is asked directly, so none
// is missed when its item is already gone, such as with a deleted page.
export const cancelUnfinishedVideos = (storage: PhotoStorage, now: Date) =>
  storage.cancelUnfinishedParts(new Date(now.getTime() - dayMs));

type CleanupOptions = { now: Date; resetDemo: boolean };

// Run once a day by Vercel's cron (ADR 0013, ADR 0016, ADR 0020). Each part
// runs even if an earlier one failed, and the summary says which did.
export const runDailyCleanup = async (
  db: Database,
  storage: PhotoStorage,
  { now, resetDemo }: CleanupOptions,
) => {
  const attempt = async <T>(name: string, task: () => Promise<T>) => {
    try {
      return { ok: true as const, result: await task() };
    } catch (error) {
      console.error(`Daily cleanup: ${name} failed`, error);
      return { ok: false as const };
    }
  };

  const abandonedUploads = await attempt("abandoned uploads", () =>
    removeAbandonedUploads(db, storage, now),
  );
  const unfinishedVideos = await attempt("unfinished videos", () =>
    cancelUnfinishedVideos(storage, now),
  );
  const fileDeletes = await attempt("file deletes", () => retryPendingFileDeletes(db, storage));
  const demo = resetDemo
    ? await attempt("demo reset", () => resetDemoAlbums(db, storage))
    : { ok: true as const, result: { reset: false } };

  return { abandonedUploads, unfinishedVideos, fileDeletes, demo };
};
