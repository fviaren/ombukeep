import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seenByEveryone } from "@/lib/audience";
import { createAlbum } from "@/server/albums/queries";
import { albums, pendingFileDeletes, mediaItems, users } from "@/server/db/schema";
import { createPage } from "@/server/pages/queries";
import { createPendingItem, markItemReady } from "@/server/media/queries";
import { allMediaFileKeys, newStorageKey } from "@/server/storage/photo-files";
import type { PhotoStorage } from "@/server/storage/photo-storage";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import { createTestDatabase, createTestUser } from "@/test/test-database";
import { unusedStorage } from "@/test/unused-storage";
import { removeAbandonedUploads, runDailyCleanup } from "./daily-cleanup";

const fakeStorage = () => {
  const deleted: string[] = [];
  const cancelledBefore: Date[] = [];
  const storage: PhotoStorage = {
    ...unusedStorage,
    cancelUnfinishedParts: async (openedBefore) => {
      cancelledBefore.push(openedBefore);
      return 2;
    },
    deleteFiles: async (fileKeys) => {
      deleted.push(...fileKeys);
    },
  };
  return { storage, deleted, cancelledBefore };
};

const hourMs = 60 * 60 * 1000;

describe("the daily cleanup", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;

  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  beforeEach(async () => {
    await db.delete(albums);
    await db.delete(users);
    await db.delete(pendingFileDeletes);
  });

  // A page with a photo per entry: pending or ready, started that many hours ago
  const pageWith = async (entries: readonly { ready: boolean; hoursAgo: number }[]) => {
    const userId = toUserIdFromVerifiedSession(await createTestUser(db, "alice"));
    const { ownership } = await createAlbum(db, userId, { title: "Fluffy", description: null });
    const page = await createPage(db, ownership, {
      title: "Box inspector",
      description: null,
      date: null,
      stickerLabel: null,
      seenBy: seenByEveryone,
    });
    const keys: string[] = [];
    for (const { ready, hoursAgo } of entries) {
      const storageKey = newStorageKey();
      keys.push(storageKey);
      const created = await createPendingItem(db, ownership, page.id, {
        storageKey,
        width: 1600,
        height: 1200,
        bytes: 1000,
        takenOn: null,
      });
      if (created.status !== "created") throw new Error(created.status);
      if (ready) await markItemReady(db, ownership, created.item.id);
      await db
        .update(mediaItems)
        .set({ createdAt: new Date(Date.now() - hoursAgo * hourMs) })
        .where(eq(mediaItems.id, created.item.id));
    }
    return keys;
  };

  it("removes uploads still pending after a day, with their files", async () => {
    const [abandoned, recent, ready] = await pageWith([
      { ready: false, hoursAgo: 25 },
      { ready: false, hoursAgo: 2 },
      { ready: true, hoursAgo: 48 },
    ]);
    const { storage, deleted } = fakeStorage();

    expect(await removeAbandonedUploads(db, storage, new Date())).toBe(1);
    const left = (await db.select().from(mediaItems)).map((photo) => photo.storageKey).sort();
    expect(left).toEqual([recent, ready].sort());
    expect(deleted.sort()).toEqual(allMediaFileKeys(abandoned!).sort());
  });

  it("runs every part and says which ones worked", async () => {
    await pageWith([{ ready: false, hoursAgo: 30 }]);
    const { storage, cancelledBefore } = fakeStorage();
    const now = new Date();

    const summary = await runDailyCleanup(db, storage, { now, resetDemo: false });
    expect(cancelledBefore).toEqual([new Date(now.getTime() - 24 * hourMs)]);
    expect(summary).toEqual({
      abandonedUploads: { ok: true, result: 1 },
      unfinishedVideos: { ok: true, result: 2 },
      fileDeletes: { ok: true, result: { deleted: 0, failed: false } },
      demo: { ok: true, result: { reset: false } },
    });
  });

  it("goes on with the other parts when one fails", async () => {
    // The demo reset fails: storage won't take its photos
    await createTestUser(db, "demo");
    await pageWith([{ ready: false, hoursAgo: 30 }]);
    const { storage } = fakeStorage();
    const broken = { ...storage, putFile: () => Promise.reject(new Error("Storage is down")) };

    const summary = await runDailyCleanup(db, broken, { now: new Date(), resetDemo: true });
    expect(summary.demo).toEqual({ ok: false });
    expect(summary.abandonedUploads).toEqual({ ok: true, result: 1 });
    expect(summary.fileDeletes.ok).toBe(true);
  });
});
