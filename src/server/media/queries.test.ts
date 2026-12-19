import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PageSeenBy } from "@/lib/audience";
import { seenByEveryone } from "@/lib/audience";
import { maxItemsPerPage, storageQuotaBytes } from "@/lib/media";
import { toAlbumAccess } from "@/server/access/album-access";
import { createAlbum, deleteAlbum } from "@/server/albums/queries";
import { albumAudiences, albums, pages, mediaItems, users } from "@/server/db/schema";
import type { AlbumMembership } from "@/server/members/membership";
import { findMembership, findOwnership } from "@/server/members/membership";
import { loadVisitorAlbum } from "@/server/visitor/queries";
import { createPage, deletePage } from "@/server/pages/queries";
import type { UserId } from "@/server/user-id";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import { addTestMember, createTestDatabase, createTestUser } from "@/test/test-database";
import type { NewMediaItem } from "./queries";
import {
  countItemsByPage,
  createPendingItem,
  deleteItem,
  findItem,
  listItems,
  listVisitorItems,
  markItemReady,
  moveItem,
  setAlbumCover,
  setPageCover,
  storageUsedBy,
  updateItemDetails,
} from "./queries";

describe("photo queries", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  let alice: AlbumMembership;
  let bobId: UserId;
  let bobsOwnAlbum: AlbumMembership;
  let pageId: string;

  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  beforeEach(async () => {
    await db.delete(albums);
    await db.delete(users);
    const aliceId = toUserIdFromVerifiedSession(await createTestUser(db, "alice"));
    bobId = toUserIdFromVerifiedSession(await createTestUser(db, "bob"));
    alice = (await createAlbum(db, aliceId, { title: "Fluffy", description: null })).ownership;
    bobsOwnAlbum = (await createAlbum(db, bobId, { title: "Bob's", description: null })).ownership;
    pageId = (await addPage(alice, "Box inspector")).id;
  });

  const addPage = async (
    membership: AlbumMembership,
    title: string,
    seenBy: PageSeenBy = seenByEveryone,
    description: string | null = null,
  ) => {
    const page = await createPage(db, membership, {
      title,
      description,
      date: null,
      stickerLabel: null,
      seenBy,
    });
    if (!page) throw new Error("Page was not created");
    return page;
  };

  const newPhoto = (overrides: Partial<NewMediaItem> = {}): NewMediaItem => ({
    storageKey: crypto.randomUUID(),
    width: 1600,
    height: 1200,
    bytes: 300_000,
    takenOn: null,
    ...overrides,
  });

  const addReadyPhoto = async (
    membership = alice,
    onPage = pageId,
    overrides: Partial<NewMediaItem> = {},
  ) => {
    const result = await createPendingItem(db, membership, onPage, newPhoto(overrides));
    if (result.status !== "created") throw new Error(`Photo was not created: ${result.status}`);
    const ready = await markItemReady(db, membership, result.item.id);
    if (!ready) throw new Error("Photo was not marked ready");
    return ready;
  };

  const addAudience = async (name: string) => {
    const [row] = await db
      .insert(albumAudiences)
      .values({ albumId: alice.albumId, kind: "named", name, passwordHash: "not-a-real-hash" })
      .returning({ id: albumAudiences.id });
    if (!row) throw new Error("Audience was not created");
    return row.id;
  };

  const idsInOrder = async () => (await listItems(db, alice, pageId))?.map((photo) => photo.id);

  describe("for members", () => {
    it("adds photos at the end of the page, pending until they're checked", async () => {
      const first = await addReadyPhoto();
      const pending = await createPendingItem(db, alice, pageId, newPhoto());
      expect(pending.status).toBe("created");
      expect(await idsInOrder()).toEqual([first.id]);

      if (pending.status !== "created") return;
      await markItemReady(db, alice, pending.item.id);
      expect(await idsInOrder()).toEqual([first.id, pending.item.id]);
    });

    it("lets an editor manage photos too", async () => {
      const editorId = toUserIdFromVerifiedSession(await createTestUser(db, "erin"));
      await addTestMember(db, alice.albumId, editorId, "editor");
      const editor = await findMembership(db, editorId, alice.albumId);
      if (!editor) throw new Error("No membership");

      const photo = await addReadyPhoto(editor);
      expect(
        await updateItemDetails(db, editor, photo.id, {
          altText: "Fluffy in a box",
          caption: null,
          takenOn: "2022-05-13",
        }),
      ).toMatchObject({ altText: "Fluffy in a box", takenOn: "2022-05-13" });
      expect(await deleteItem(db, editor, photo.id)).toEqual({ storageKey: photo.storageKey });
    });

    it("counts storage against the uploader, pending uploads and every album included", async () => {
      await addReadyPhoto(alice, pageId, { bytes: 1000 });
      await createPendingItem(db, alice, pageId, newPhoto({ bytes: 500 }));
      const otherPage = await addPage(alice, "Naps");
      await addReadyPhoto(alice, otherPage.id, { bytes: 250 });
      await addReadyPhoto(bobsOwnAlbum, (await addPage(bobsOwnAlbum, "Bob's page")).id, {
        bytes: 9999,
      });
      expect(await storageUsedBy(db, alice.userId)).toBe(1750);
    });

    it("refuses a photo that would go over the uploader's storage", async () => {
      await addReadyPhoto(alice, pageId, { bytes: storageQuotaBytes - 1000 });
      expect((await createPendingItem(db, alice, pageId, newPhoto({ bytes: 1001 }))).status).toBe(
        "over-quota",
      );
      expect((await createPendingItem(db, alice, pageId, newPhoto({ bytes: 1000 }))).status).toBe(
        "created",
      );
    });

    it("refuses a photo on a full page", async () => {
      await db.insert(mediaItems).values(
        Array.from({ length: maxItemsPerPage }, (_, position) => ({
          pageId,
          uploadedBy: alice.userId,
          status: "ready" as const,
          position,
          storageKey: crypto.randomUUID(),
          width: 10,
          height: 10,
          bytes: 1,
        })),
      );
      expect((await createPendingItem(db, alice, pageId, newPhoto())).status).toBe("page-full");
    });

    it("moves a photo to a position, clamped to the page", async () => {
      const [a, b, c] = [await addReadyPhoto(), await addReadyPhoto(), await addReadyPhoto()];
      if (!a || !b || !c) throw new Error("Photos were not created");

      expect(await moveItem(db, alice, c.id, 1)).toEqual({
        status: "moved",
        position: 1,
        total: 3,
      });
      expect(await idsInOrder()).toEqual([c.id, a.id, b.id]);

      expect(await moveItem(db, alice, c.id, 99)).toMatchObject({ position: 3 });
      expect(await idsInOrder()).toEqual([a.id, b.id, c.id]);
    });

    it("rejects details that break the field rules", async () => {
      const photo = await addReadyPhoto();
      await expect(
        updateItemDetails(db, alice, photo.id, { altText: "", caption: null, takenOn: null }),
      ).rejects.toThrow();
      await expect(
        updateItemDetails(db, alice, photo.id, {
          altText: null,
          caption: "x".repeat(301),
          takenOn: null,
        }),
      ).rejects.toThrow();
    });
  });

  describe("other albums", () => {
    it("can't see, change, move or delete another album's photos", async () => {
      const photo = await addReadyPhoto();

      expect(await listItems(db, bobsOwnAlbum, pageId)).toBeNull();
      expect(await findItem(db, bobsOwnAlbum, photo.id)).toBeNull();
      expect(
        await updateItemDetails(db, bobsOwnAlbum, photo.id, {
          altText: "Mine now",
          caption: null,
          takenOn: null,
        }),
      ).toBeNull();
      expect(await moveItem(db, bobsOwnAlbum, photo.id, 1)).toEqual({ status: "not-found" });
      expect(await deleteItem(db, bobsOwnAlbum, photo.id)).toBeNull();
      expect(await markItemReady(db, bobsOwnAlbum, photo.id)).toBeNull();
      expect(await findItem(db, alice, photo.id)).toMatchObject({ altText: null });
    });

    it("can't add photos to another album's page", async () => {
      expect((await createPendingItem(db, bobsOwnAlbum, pageId, newPhoto())).status).toBe(
        "page-not-found",
      );
    });

    it("finds nothing for IDs that aren't UUIDs", async () => {
      expect(await findItem(db, alice, "not-a-uuid")).toBeNull();
      expect(await listItems(db, alice, "not-a-uuid")).toBeNull();
    });
  });

  describe("covers", () => {
    const coverOf = async (id: string) =>
      (await db.select({ cover: pages.coverPhotoId }).from(pages).where(eq(pages.id, id)))[0]
        ?.cover;

    it("only accepts a ready photo of the same page as its cover", async () => {
      const photo = await addReadyPhoto();
      const otherPage = await addPage(alice, "Naps");
      const elsewhere = await addReadyPhoto(alice, otherPage.id);
      const pending = await createPendingItem(db, alice, pageId, newPhoto());
      if (pending.status !== "created") throw new Error("Photo was not created");

      expect(await setPageCover(db, alice, pageId, elsewhere.id)).toBe(false);
      expect(await setPageCover(db, alice, pageId, pending.item.id)).toBe(false);
      expect(await setPageCover(db, bobsOwnAlbum, pageId, photo.id)).toBe(false);
      expect(await coverOf(pageId)).toBeNull();

      expect(await setPageCover(db, alice, pageId, photo.id)).toBe(true);
      expect(await coverOf(pageId)).toBe(photo.id);
    });

    it("falls back to no choice when the cover photo is deleted", async () => {
      const photo = await addReadyPhoto();
      await setPageCover(db, alice, pageId, photo.id);
      await deleteItem(db, alice, photo.id);
      expect(await coverOf(pageId)).toBeNull();
    });

    it("only accepts a page of the same album as the album's cover", async () => {
      const bobsPage = await addPage(bobsOwnAlbum, "Bob's page");
      expect(await setAlbumCover(db, alice, bobsPage.id)).toBe(false);
      expect(await setAlbumCover(db, alice, pageId)).toBe(true);

      const albumCover = async () =>
        (
          await db
            .select({ cover: albums.coverPageId })
            .from(albums)
            .where(eq(albums.id, alice.albumId))
        )[0]?.cover;
      expect(await albumCover()).toBe(pageId);

      await deletePage(db, alice, pageId);
      expect(await albumCover()).toBeNull();
    });
  });

  describe("deleting pages and albums", () => {
    it("returns the storage keys of the page's photos, pending ones included", async () => {
      const ready = await addReadyPhoto();
      const pending = await createPendingItem(db, alice, pageId, newPhoto());
      const otherPage = await addPage(alice, "Naps");
      await addReadyPhoto(alice, otherPage.id);
      if (pending.status !== "created") throw new Error("Photo was not created");

      expect(await deletePage(db, bobsOwnAlbum, pageId)).toBeNull();
      expect(await listItems(db, alice, pageId)).toHaveLength(1);

      const deleted = await deletePage(db, alice, pageId);
      expect(deleted?.storageKeys.sort()).toEqual(
        [ready.storageKey, pending.item.storageKey].sort(),
      );
      expect(await listItems(db, alice, otherPage.id)).toHaveLength(1);
    });

    it("returns the storage keys of every photo in the album", async () => {
      const first = await addReadyPhoto();
      const second = await addReadyPhoto(alice, (await addPage(alice, "Naps")).id);
      await addReadyPhoto(bobsOwnAlbum, (await addPage(bobsOwnAlbum, "Bob's page")).id);

      const ownership = await findOwnership(db, alice.userId, alice.albumId);
      if (!ownership) throw new Error("No ownership");
      const deleted = await deleteAlbum(db, ownership);
      expect(deleted?.storageKeys.sort()).toEqual([first.storageKey, second.storageKey].sort());
      expect(await storageUsedBy(db, bobId)).toBeGreaterThan(0);
    });
  });

  describe("for visitors", () => {
    it("shows the ready photos of a page for everyone", async () => {
      const photo = await addReadyPhoto();
      await createPendingItem(db, alice, pageId, newPhoto());
      const everyone = toAlbumAccess(alice.albumId, "grant", {
        kind: "audiences",
        audienceIds: [],
      });
      expect((await listVisitorItems(db, everyone, pageId))?.map((p) => p.id)).toEqual([photo.id]);
    });

    it("shows a limited page's photos only to its audiences", async () => {
      const family = await addAudience("Family");
      const friends = await addAudience("Friends");
      const limited = await addPage(alice, "Dressed up", {
        visibility: "audiences",
        audienceIds: [family],
      });
      const photo = await addReadyPhoto(alice, limited.id);

      const asFamily = toAlbumAccess(alice.albumId, "grant", {
        kind: "audiences",
        audienceIds: [family],
      });
      const asFriends = toAlbumAccess(alice.albumId, "grant", {
        kind: "audiences",
        audienceIds: [friends],
      });
      expect((await listVisitorItems(db, asFamily, limited.id))?.map((p) => p.id)).toEqual([
        photo.id,
      ]);
      expect(await listVisitorItems(db, asFriends, limited.id)).toBeNull();
    });

    it("hides a page whose audiences were all deleted", async () => {
      const family = await addAudience("Family");
      const limited = await addPage(alice, "Dressed up", {
        visibility: "audiences",
        audienceIds: [family],
      });
      await addReadyPhoto(alice, limited.id);
      await db.delete(albumAudiences).where(eq(albumAudiences.id, family));

      const asFamily = toAlbumAccess(alice.albumId, "grant", {
        kind: "audiences",
        audienceIds: [family],
      });
      expect(await listVisitorItems(db, asFamily, limited.id)).toBeNull();
    });

    it("never shows another album's photos, whatever the access", async () => {
      await addReadyPhoto();
      const toBobsAlbum = toAlbumAccess(bobsOwnAlbum.albumId, "member", { kind: "all" });
      expect(await listVisitorItems(db, toBobsAlbum, pageId)).toBeNull();
    });
  });
  it("counts each page's ready photos for members", async () => {
    await addReadyPhoto();
    await addReadyPhoto();
    await createPendingItem(db, alice, pageId, newPhoto());
    await addReadyPhoto(bobsOwnAlbum, (await addPage(bobsOwnAlbum, "Bob's page")).id);
    expect([...(await countItemsByPage(db, alice))]).toEqual([[pageId, 2]]);
  });

  describe("in the album's contents for visitors", () => {
    const everyone = () =>
      toAlbumAccess(alice.albumId, "grant", { kind: "audiences", audienceIds: [] });
    const contents = async () => {
      const visitorAlbum = await loadVisitorAlbum(db, everyone());
      if (!visitorAlbum) throw new Error("No album");
      return visitorAlbum;
    };

    it("leaves out pages with no photos and no description", async () => {
      const told = await addPage(alice, "Only words", seenByEveryone, "No photos, just a story.");
      const empty = await addPage(alice, "Nothing yet");
      await createPendingItem(db, alice, empty.id, newPhoto());
      await addReadyPhoto();

      const { pages: shown, emptyPageIds } = await contents();
      expect(shown.map((page) => page.title)).toEqual(["Box inspector", "Only words"]);
      expect(shown.find((page) => page.id === told.id)?.itemCount).toBe(0);
      expect([...emptyPageIds]).toEqual([empty.id]);
    });

    it("shows the chosen cover first, then the earliest other photos", async () => {
      const added = [];
      for (let i = 0; i < 5; i++) added.push(await addReadyPhoto());
      const [first, second, third, , fifth] = added;
      await setPageCover(db, alice, pageId, fifth?.id ?? null);

      const [page] = (await contents()).pages;
      expect(page?.itemCount).toBe(5);
      expect(page?.previews.map((photo) => photo.id)).toEqual([fifth?.id, first?.id, second?.id]);
      await setPageCover(db, alice, pageId, null);
      expect((await contents()).pages[0]?.previews.map((photo) => photo.id)).toEqual([
        first?.id,
        second?.id,
        third?.id,
      ]);
    });

    it("counts videos apart, and a video can be the cover", async () => {
      const photo = await addReadyPhoto();
      const video = await addReadyPhoto(alice, pageId, { durationMs: 15_000 });
      // Not ready yet, so it doesn't count
      await createPendingItem(db, alice, pageId, newPhoto({ durationMs: 9_000 }));
      await setPageCover(db, alice, pageId, video.id);

      const [page] = (await contents()).pages;
      expect(page?.counts).toEqual({ photos: 1, videos: 1 });
      expect(page?.previews.map(({ id, durationMs }) => [id, durationMs])).toEqual([
        [video.id, 15_000],
        [photo.id, null],
      ]);
    });

    it("never shows photos of a page the visitor can't see", async () => {
      const family = await addAudience("Family");
      const limited = await addPage(alice, "Dressed up", {
        visibility: "audiences",
        audienceIds: [family],
      });
      const hidden = await addReadyPhoto(alice, limited.id);
      await addReadyPhoto();

      const { pages: shown, emptyPageIds } = await contents();
      expect(shown.map((page) => page.title)).toEqual(["Box inspector"]);
      expect(shown.flatMap((page) => page.previews.map((photo) => photo.id))).not.toContain(
        hidden.id,
      );
      expect(emptyPageIds.has(limited.id)).toBe(false);
    });
  });
});
