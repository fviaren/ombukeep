import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { verifyPassword } from "better-auth/crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { DemoPage } from "@/content/demo";
import { demo } from "@/content/demo";
import { accounts, albumMembers, albums, pages, mediaItems, users } from "@/server/db/schema";
import type { PhotoStorage } from "@/server/storage/photo-storage";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import { createTestDatabase } from "@/test/test-database";
import { resetDemoAlbums, restoreMissingDemoFiles, seedDemoAlbums } from "./demo-albums";

// Storage in memory, which remembers what's in it
const memoryStorage = () => {
  const files = new Map<string, Uint8Array>();
  const storage: PhotoStorage = {
    signUpload: () => Promise.reject(new Error("Not used")),
    signDownload: () => Promise.reject(new Error("Not used")),
    putFile: async (fileKey, bytes) => {
      files.set(fileKey, bytes);
    },
    readStart: async (fileKey, length) => files.get(fileKey)?.slice(0, length) ?? null,
    deleteFiles: async (fileKeys) => {
      for (const fileKey of fileKeys) files.delete(fileKey);
    },
  };
  return { storage, files };
};

const demoPhotoCount = demo.albums
  .flatMap((album): readonly DemoPage[] => album.pages)
  .reduce((count, page) => count + page.photos.length, 0);

describe("the demo albums (ADR 0014)", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;

  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  const demoAlbums = (userId: string) =>
    db
      .select({ id: albums.id, title: albums.title })
      .from(albums)
      .innerJoin(albumMembers, eq(albumMembers.albumId, albums.id))
      .where(eq(albumMembers.userId, userId));

  it("adds every page and photo, with its alt text, in the order written", async () => {
    const userId = randomUUID();
    await db.insert(users).values({ id: userId, name: "Demo", email: `${userId}@example.com` });
    const { storage, files } = memoryStorage();

    await seedDemoAlbums(db, storage, toUserIdFromVerifiedSession(userId));

    const seeded = await demoAlbums(userId);
    expect(seeded.map((album) => album.title).sort()).toEqual(
      demo.albums.map((album) => album.title).sort(),
    );
    const firstPage: DemoPage | undefined = demo.albums[0].pages[0];
    if (!firstPage) throw new Error("The demo has no pages");
    const [page] = await db.select().from(pages).where(eq(pages.title, firstPage.title));
    const stored = await db
      .select()
      .from(mediaItems)
      .where(eq(mediaItems.pageId, page!.id))
      .orderBy(mediaItems.position);
    expect(stored.map((photo) => photo.altText)).toEqual(firstPage.photos.map((p) => p.alt));
    expect(stored.every((photo) => photo.status === "ready")).toBe(true);
    // Three sizes of each photo
    expect(files.size).toBe(demoPhotoCount * 3);
  });

  it("starts again from the beginning when reset, removing the old files", async () => {
    const userId = randomUUID();
    await db.insert(users).values({ id: userId, name: "Demo", email: demo.email });
    const { storage, files } = memoryStorage();
    await seedDemoAlbums(db, storage, toUserIdFromVerifiedSession(userId));
    const before = new Set(files.keys());

    // Someone trying the demo renames an album
    const [album] = await demoAlbums(userId);
    await db.update(albums).set({ title: "Renamed" }).where(eq(albums.id, album!.id));

    expect(await resetDemoAlbums(db, storage)).toEqual({ reset: true });
    const after = await demoAlbums(userId);
    expect(after.map((row) => row.title)).not.toContain("Renamed");
    expect(after).toHaveLength(demo.albums.length);
    expect(files.size).toBe(demoPhotoCount * 3);
    expect([...files.keys()].some((key) => before.has(key))).toBe(false);
  }, 30_000);

  it("gives the demo account the password the demo describes", async () => {
    const userId = randomUUID();
    await db.delete(users).where(eq(users.email, demo.email));
    await db.insert(users).values({ id: userId, name: "Demo", email: demo.email });
    await db.insert(accounts).values({
      id: randomUUID(),
      userId,
      accountId: userId,
      providerId: "credential",
      password: "an old hash",
    });

    await resetDemoAlbums(db, memoryStorage().storage);

    const [account] = await db.select().from(accounts).where(eq(accounts.userId, userId));
    expect(account?.password).toBeTruthy();
    expect(await verifyPassword({ hash: account?.password ?? "", password: demo.password })).toBe(
      true,
    );
  }, 30_000);

  describe("on a preview", () => {
    const seededDemo = async () => {
      const userId = randomUUID();
      await db.delete(users).where(eq(users.email, demo.email));
      await db.insert(users).values({ id: userId, name: "Demo", email: demo.email });
      const production = memoryStorage();
      await seedDemoAlbums(db, production.storage, toUserIdFromVerifiedSession(userId));
      return { userId, production };
    };

    it("stores the demo again when its files are in another bucket", async () => {
      const { userId, production } = await seededDemo();
      const preview = memoryStorage();

      expect(await restoreMissingDemoFiles(db, preview.storage)).toEqual({ reset: true });
      expect(preview.files.size).toBe(demoPhotoCount * 3);
      expect(await demoAlbums(userId)).toHaveLength(demo.albums.length);
      // Production's bucket is never touched
      expect(production.files.size).toBe(demoPhotoCount * 3);
    }, 30_000);

    it("leaves the demo alone when its files are there", async () => {
      const { production } = await seededDemo();
      const before = new Set(production.files.keys());

      expect(await restoreMissingDemoFiles(db, production.storage)).toEqual({ reset: false });
      expect(new Set(production.files.keys())).toEqual(before);
    }, 30_000);
  });
});
