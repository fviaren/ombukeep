import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createAlbum } from "@/server/albums/queries";
import { users } from "@/server/db/schema";
import type { OwnerId } from "@/server/owner";
import { toOwnerIdFromVerifiedSession } from "@/server/owner";
import { createTestDatabase, createTestUser } from "@/test/test-database";
import { createPage, deletePage, findPage, listPages, movePage, updatePage } from "./queries";

describe("page queries", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  let alice: OwnerId;
  let bob: OwnerId;
  let albumId: string;

  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  beforeEach(async () => {
    await db.delete(users);
    alice = toOwnerIdFromVerifiedSession(await createTestUser(db, "alice"));
    bob = toOwnerIdFromVerifiedSession(await createTestUser(db, "bob"));
    albumId = (await createAlbum(db, alice, { title: "Biscuit", description: null })).id;
  });

  const addPages = async (...titles: string[]) => {
    const created = [];
    for (const title of titles) {
      created.push(
        await createPage(db, alice, albumId, {
          title,
          description: null,
          date: null,
          stickerLabel: null,
        }),
      );
    }
    return created.map((page) => {
      if (!page) throw new Error("Page was not created");
      return page;
    });
  };

  const titlesInOrder = async () =>
    (await listPages(db, alice, albumId))?.map((page) => page.title);

  it("adds new pages at the end", async () => {
    await addPages("Coming home", "First snow", "Birthday");
    expect(await titlesInOrder()).toEqual(["Coming home", "First snow", "Birthday"]);
  });

  it("stores and returns partial dates", async () => {
    const page = await createPage(db, alice, albumId, {
      title: "First snow",
      description: null,
      date: { precision: "season", year: 2026, season: "winter" },
      stickerLabel: null,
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
    const input = { title: "The ceremony at the old church", description: null, date: null };

    await updatePage(db, alice, pageId, { ...input, stickerLabel: "Vows" });
    expect((await findPage(db, alice, pageId))?.stickerLabel).toBe("Vows");
    await updatePage(db, alice, pageId, { ...input, stickerLabel: null });
    expect((await findPage(db, alice, pageId))?.stickerLabel).toBeNull();
  });

  it("refuses sticker labels that are too long to print", async () => {
    await expect(
      createPage(db, alice, albumId, {
        title: "Birthday",
        description: null,
        date: null,
        stickerLabel: "x".repeat(41),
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

  it("doesn't let another owner add, read, change, move or delete pages", async () => {
    const [page] = await addPages("Coming home");
    const pageId = page?.id ?? "";
    const input = { title: "Hacked", description: null, date: null, stickerLabel: null };

    expect(await createPage(db, bob, albumId, input)).toBeNull();
    expect(await listPages(db, bob, albumId)).toBeNull();
    expect(await findPage(db, bob, pageId)).toBeNull();
    expect(await updatePage(db, bob, pageId, input)).toBeNull();
    expect(await movePage(db, bob, pageId, "down")).toEqual({ status: "not-found" });
    expect(await deletePage(db, bob, pageId)).toBe(false);

    expect(await titlesInOrder()).toEqual(["Coming home"]);
  });
});
