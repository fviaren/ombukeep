import { and, eq, sql } from "drizzle-orm";
import { bigint, date, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seenByEveryone } from "@/lib/audience";
import { createAlbum } from "@/server/albums/queries";
import { albums, mediaItems, pages, users } from "@/server/db/schema";
import { createPage } from "@/server/pages/queries";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import { createTestDatabase, createTestUser } from "@/test/test-database";

// The "photos" table exactly as the previous version declares it. While a
// deploy switches over, that version keeps running against the migrated
// database, through the view that migration 0011 leaves (ADR 0021).
const previousPhotos = pgTable("photos", {
  id: uuid("id").primaryKey().defaultRandom(),
  pageId: uuid("page_id").notNull(),
  uploadedBy: text("uploaded_by"),
  status: text("status", { enum: ["pending", "ready"] })
    .notNull()
    .default("pending"),
  position: integer("position").notNull(),
  storageKey: text("storage_key").notNull().unique(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  bytes: bigint("bytes", { mode: "number" }).notNull(),
  altText: text("alt_text"),
  caption: text("caption"),
  takenOn: date("taken_on", { mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

describe("media items migration", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  let userId: string;
  let pageId: string;

  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  beforeEach(async () => {
    await db.delete(albums);
    await db.delete(users);
    userId = await createTestUser(db, "alice");
    const { ownership } = await createAlbum(db, toUserIdFromVerifiedSession(userId), {
      title: "Fluffy",
      description: null,
    });
    const page = await createPage(db, ownership, {
      title: "Box inspector",
      description: null,
      date: null,
      stickerLabel: null,
      seenBy: seenByEveryone,
    });
    if (!page) throw new Error("Page was not created");
    pageId = page.id;
  });

  const item = (overrides: Partial<typeof mediaItems.$inferInsert> = {}) => ({
    pageId,
    uploadedBy: userId,
    position: 0,
    storageKey: crypto.randomUUID(),
    width: 1600,
    height: 1200,
    bytes: 300_000,
    ...overrides,
  });

  describe("the previous version, through the old name", () => {
    it("adds a photo the way it always did, and it becomes a media item", async () => {
      const [added] = await db
        .insert(previousPhotos)
        .values({
          pageId,
          uploadedBy: userId,
          position: sql`(select coalesce(max(${previousPhotos.position}) + 1, 0) from ${previousPhotos} where ${previousPhotos.pageId} = ${pageId})`,
          storageKey: crypto.randomUUID(),
          width: 1600,
          height: 1200,
          bytes: 300_000,
        })
        .returning();
      expect(added?.status).toBe("pending");

      const [stored] = await db.select().from(mediaItems).where(eq(mediaItems.id, added!.id));
      expect(stored).toMatchObject({ kind: "photo", durationMs: null, position: 0 });
    });

    it("reads, edits and deletes photos added by the new version", async () => {
      const [photo] = await db.insert(mediaItems).values(item()).returning();

      const [read] = await db.select().from(previousPhotos).where(eq(previousPhotos.id, photo!.id));
      expect(read?.storageKey).toBe(photo?.storageKey);

      await db
        .update(previousPhotos)
        .set({ status: "ready", altText: "Fluffy in a box" })
        .where(eq(previousPhotos.id, photo!.id));
      const [edited] = await db.select().from(mediaItems).where(eq(mediaItems.id, photo!.id));
      expect(edited).toMatchObject({ status: "ready", altText: "Fluffy in a box" });

      const deleted = await db
        .delete(previousPhotos)
        .where(and(eq(previousPhotos.id, photo!.id), eq(previousPhotos.pageId, pageId)))
        .returning({ storageKey: previousPhotos.storageKey });
      expect(deleted).toEqual([{ storageKey: photo?.storageKey }]);
      expect(await db.select().from(mediaItems)).toEqual([]);
    });

    it("never sees videos, which it couldn't show", async () => {
      await db.insert(mediaItems).values(item());
      await db.insert(mediaItems).values(item({ kind: "video", durationMs: 15_000, position: 1 }));
      expect(await db.select().from(previousPhotos)).toHaveLength(1);
    });

    it("can still choose a photo as the page's cover", async () => {
      const [photo] = await db.insert(previousPhotos).values(item()).returning();
      await db.update(pages).set({ coverPhotoId: photo!.id }).where(eq(pages.id, pageId));
      const [page] = await db.select().from(pages).where(eq(pages.id, pageId));
      expect(page?.coverPhotoId).toBe(photo?.id);
    });
  });

  describe("kinds", () => {
    it("keeps a duration for videos only", async () => {
      await expect(db.insert(mediaItems).values(item({ kind: "video" }))).rejects.toThrow();
      await expect(
        db.insert(mediaItems).values(item({ kind: "video", durationMs: 0 })),
      ).rejects.toThrow();
      await expect(db.insert(mediaItems).values(item({ durationMs: 15_000 }))).rejects.toThrow();

      await db.insert(mediaItems).values(item({ kind: "video", durationMs: 15_000 }));
      expect(await db.select().from(mediaItems)).toHaveLength(1);
    });

    it("refuses kinds that don't exist", async () => {
      await expect(
        db.execute(
          sql`insert into media_items (page_id, kind, position, storage_key, width, height, bytes) values (${pageId}, 'audio', 0, 'k', 1, 1, 1)`,
        ),
      ).rejects.toThrow();
    });
  });
});
