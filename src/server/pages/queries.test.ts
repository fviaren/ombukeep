import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seenByEveryone } from "@/lib/audience";
import { createAlbum } from "@/server/albums/queries";
import { albums, users } from "@/server/db/schema";
import type { AlbumMembership } from "@/server/members/membership";
import { findMembership } from "@/server/members/membership";
import type { UserId } from "@/server/user-id";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import { addTestMember, createTestDatabase, createTestUser } from "@/test/test-database";
import { createPage, deletePage, findPage, listPages, movePage, updatePage } from "./queries";

describe("page queries", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  let alice: AlbumMembership;
  let bob: UserId;
  let bobsOwnAlbum: AlbumMembership;

  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  beforeEach(async () => {
    // Deleting an account keeps albums with no owner left until account
    // deletion is built (ADR 0010), so albums are cleared too
    await db.delete(albums);
    await db.delete(users);
    const aliceId = toUserIdFromVerifiedSession(await createTestUser(db, "alice"));
    bob = toUserIdFromVerifiedSession(await createTestUser(db, "bob"));
    alice = (await createAlbum(db, aliceId, { title: "Biscuit", description: null })).ownership;
    bobsOwnAlbum = (await createAlbum(db, bob, { title: "Bob's", description: null })).ownership;
  });

  const addPages = async (...titles: string[]) => {
    const created = [];
    for (const title of titles) {
      created.push(
        await createPage(db, alice, {
          title,
          description: null,
          date: null,
          stickerLabel: null,
          seenBy: seenByEveryone,
        }),
      );
    }
    return created.map((page) => {
      if (!page) throw new Error("Page was not created");
      return page;
    });
  };

  const titlesInOrder = async () => (await listPages(db, alice))?.map((page) => page.title);

  it("adds new pages at the end", async () => {
    await addPages("Coming home", "First snow", "Birthday");
    expect(await titlesInOrder()).toEqual(["Coming home", "First snow", "Birthday"]);
  });

  it("stores and returns partial dates", async () => {
    const page = await createPage(db, alice, {
      title: "First snow",
      description: null,
      date: { precision: "season", year: 2026, season: "winter" },
      stickerLabel: null,
      seenBy: seenByEveryone,
    });
    expect((await findPage(db, alice, page?.id ?? ""))?.date).toEqual({
      precision: "season",
      year: 2026,
      season: "winter",
    });
  });

  it("stores a sticker label and clears it again", async () => {
    const [page] = await addPages("The ceremony at the old church");
    const pageId = page?.id ?? "";
    const input = {
      title: "The ceremony at the old church",
      description: null,
      date: null,
      seenBy: seenByEveryone,
    };

    await updatePage(db, alice, pageId, { ...input, stickerLabel: "Vows" });
    expect((await findPage(db, alice, pageId))?.stickerLabel).toBe("Vows");
    await updatePage(db, alice, pageId, { ...input, stickerLabel: null });
    expect((await findPage(db, alice, pageId))?.stickerLabel).toBeNull();
  });

  it("refuses sticker labels that are too long to print", async () => {
    await expect(
      createPage(db, alice, {
        title: "Birthday",
        description: null,
        date: null,
        stickerLabel: "x".repeat(41),
        seenBy: seenByEveryone,
      }),
    ).rejects.toThrow();
  });

  it("moves a page up and down, and reports where it landed", async () => {
    const [, snow] = await addPages("Coming home", "First snow", "Birthday");

    expect(await movePage(db, alice, snow?.id ?? "", "up")).toEqual({
      status: "moved",
      position: 1,
      total: 3,
    });
    expect(await titlesInOrder()).toEqual(["First snow", "Coming home", "Birthday"]);

    expect(await movePage(db, alice, snow?.id ?? "", "up")).toEqual({ status: "at-edge" });
  });

  it("keeps a clean order after a page in the middle is deleted", async () => {
    const [, snow, birthday] = await addPages("Coming home", "First snow", "Birthday");
    await deletePage(db, alice, snow?.id ?? "");

    await movePage(db, alice, birthday?.id ?? "", "up");
    expect(await titlesInOrder()).toEqual(["Birthday", "Coming home"]);
  });

  it("never reaches pages of another album through a membership", async () => {
    const [page] = await addPages("Coming home");
    const pageId = page?.id ?? "";
    const input = {
      title: "Hacked",
      description: null,
      date: null,
      stickerLabel: null,
      seenBy: seenByEveryone,
    };

    // Bob owns an album, but not this one: his membership can't reach the page
    expect(await findMembership(db, bob, alice.albumId)).toBeNull();
    expect(await findPage(db, bobsOwnAlbum, pageId)).toBeNull();
    expect(await updatePage(db, bobsOwnAlbum, pageId, input)).toBeNull();
    expect(await movePage(db, bobsOwnAlbum, pageId, "down")).toEqual({ status: "not-found" });
    expect(await deletePage(db, bobsOwnAlbum, pageId)).toBeNull();
    expect(await listPages(db, bobsOwnAlbum)).toEqual([]);

    expect(await titlesInOrder()).toEqual(["Coming home"]);
  });

  it("lets an editor add, change, move and delete pages", async () => {
    await addTestMember(db, alice.albumId, bob, "editor");
    const editor = await findMembership(db, bob, alice.albumId);
    if (!editor) throw new Error("Bob should be an editor");
    const [first] = await addPages("Coming home");

    const added = await createPage(db, editor, {
      title: "First snow",
      description: null,
      date: null,
      stickerLabel: null,
      seenBy: seenByEveryone,
    });
    await updatePage(db, editor, first?.id ?? "", {
      title: "Home at last",
      description: null,
      date: null,
      stickerLabel: null,
      seenBy: seenByEveryone,
    });
    await movePage(db, editor, added.id, "up");
    expect(await titlesInOrder()).toEqual(["First snow", "Home at last"]);

    expect(await deletePage(db, editor, added.id)).toEqual({ storageKeys: [] });
    expect(await titlesInOrder()).toEqual(["Home at last"]);
  });
});
