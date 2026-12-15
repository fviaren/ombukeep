import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { pendingFileDeletes } from "@/server/db/schema";
import { createTestDatabase } from "@/test/test-database";
import { unusedStorage } from "@/test/unused-storage";
import { removeItemFiles, retryPendingFileDeletes } from "./file-deletes";
import { allMediaFileKeys, newStorageKey } from "./photo-files";
import type { PhotoStorage } from "./photo-storage";

// Storage that's either reachable or down, and remembers what it deleted
const fakeStorage = () => {
  const deleted: string[] = [];
  let down = false;
  const storage: PhotoStorage = {
    ...unusedStorage,
    deleteFiles: async (fileKeys) => {
      if (down) throw new Error("Storage is down");
      deleted.push(...fileKeys);
    },
  };
  return { storage, deleted, setDown: (value: boolean) => (down = value) };
};

describe("removing photo files", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;

  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  beforeEach(async () => {
    await db.delete(pendingFileDeletes);
  });

  const pending = async () =>
    (await db.select().from(pendingFileDeletes)).map((row) => row.storageKey).sort();

  it("deletes every size of each photo", async () => {
    const fake = fakeStorage();
    const keys = [newStorageKey(), newStorageKey()];
    await removeItemFiles(db, fake.storage, keys);
    expect(fake.deleted).toEqual(keys.flatMap(allMediaFileKeys));
    expect(await pending()).toEqual([]);
  });

  it("notes the files when storage is down, and the cleanup retries them", async () => {
    const fake = fakeStorage();
    const keys = [newStorageKey(), newStorageKey()];
    fake.setDown(true);
    await removeItemFiles(db, fake.storage, keys);
    await removeItemFiles(db, fake.storage, [keys[0]!]);
    expect(await pending()).toEqual([...keys].sort());

    expect(await retryPendingFileDeletes(db, fake.storage)).toEqual({ deleted: 0, failed: true });
    expect(await pending()).toEqual([...keys].sort());

    fake.setDown(false);
    expect(await retryPendingFileDeletes(db, fake.storage)).toEqual({ deleted: 2, failed: false });
    expect(fake.deleted.sort()).toEqual(keys.flatMap(allMediaFileKeys).sort());
    expect(await pending()).toEqual([]);
  });
});
