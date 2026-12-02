import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { users } from "@/server/db/schema";
import type { OwnerId } from "@/server/owner";
import { toOwnerIdFromVerifiedSession } from "@/server/owner";
import { createPage } from "@/server/pages/queries";
import { createTestDatabase, createTestUser } from "@/test/test-database";
import { createAlbum, deleteAlbum, findAlbum, listAlbums, updateAlbum } from "./queries";

describe("album queries are scoped to their owner", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  let alice: OwnerId;
  let bob: OwnerId;

  // Starting PGlite takes a few seconds, so one database serves the whole file
  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  beforeEach(async () => {
    await db.delete(users);
    alice = toOwnerIdFromVerifiedSession(await createTestUser(db, "alice"));
    bob = toOwnerIdFromVerifiedSession(await createTestUser(db, "bob"));
  });

  it("lists only the owner's albums, with page counts", async () => {
    const trip = await createAlbum(db, alice, { title: "Alice's trip", description: null });
    await createPage(db, alice, trip.id, {
      title: "Day one",
      description: null,
      date: null,
      stickerLabel: null,
    });
    await createAlbum(db, bob, { title: "Bob's wedding", description: null });

    const aliceAlbums = await listAlbums(db, alice);

    expect(aliceAlbums.map((album) => [album.title, album.pageCount])).toEqual([
      ["Alice's trip", 1],
    ]);
  });

  it("doesn't find another owner's album, even with its ID", async () => {
    const bobsAlbum = await createAlbum(db, bob, { title: "Bob's wedding", description: null });

    expect(await findAlbum(db, alice, bobsAlbum.id)).toBeNull();
    expect(await findAlbum(db, bob, bobsAlbum.id)).not.toBeNull();
  });

  it("treats an ID that isn't a UUID as not found", async () => {
    expect(await findAlbum(db, alice, "not-a-uuid")).toBeNull();
    expect(await updateAlbum(db, alice, "1 or 1=1", { title: "x", description: null })).toBeNull();
  });

  it("doesn't update or delete another owner's album", async () => {
    const bobsAlbum = await createAlbum(db, bob, { title: "Bob's wedding", description: null });

    expect(
      await updateAlbum(db, alice, bobsAlbum.id, { title: "Mine now", description: null }),
    ).toBeNull();
    expect(await deleteAlbum(db, alice, bobsAlbum.id)).toBe(false);
    expect((await findAlbum(db, bob, bobsAlbum.id))?.title).toBe("Bob's wedding");
  });

  it("updates and deletes the owner's own album", async () => {
    const album = await createAlbum(db, alice, { title: "Draft", description: null });

    const updated = await updateAlbum(db, alice, album.id, {
      title: "Our trip",
      description: "Two weeks by train",
    });
    expect(updated?.description).toBe("Two weeks by train");

    expect(await deleteAlbum(db, alice, album.id)).toBe(true);
    expect(await findAlbum(db, alice, album.id)).toBeNull();
  });

  it("rejects an empty album title in the database itself", async () => {
    await expect(createAlbum(db, alice, { title: "", description: null })).rejects.toThrow();
  });
});
