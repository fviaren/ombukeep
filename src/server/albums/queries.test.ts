import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { toOwnerIdFromVerifiedSession, type OwnerId } from "@/server/owner";
import { createTestDatabase, createTestUser } from "@/test/test-database";
import { pages, users } from "@/server/db/schema";
import { createAlbum, findAlbum, listAlbums, listPages } from "./queries";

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

  it("lists only the owner's albums", async () => {
    await createAlbum(db, alice, { title: "Alice's trip" });
    await createAlbum(db, bob, { title: "Bob's wedding" });

    const aliceAlbums = await listAlbums(db, alice);

    expect(aliceAlbums.map((album) => album.title)).toEqual(["Alice's trip"]);
  });

  it("doesn't find another owner's album, even with its ID", async () => {
    const bobsAlbum = await createAlbum(db, bob, { title: "Bob's wedding" });

    expect(await findAlbum(db, alice, bobsAlbum.id)).toBeNull();
    expect(await findAlbum(db, bob, bobsAlbum.id)).not.toBeNull();
  });

  it("doesn't list pages of another owner's album", async () => {
    const bobsAlbum = await createAlbum(db, bob, { title: "Bob's wedding" });
    await db.insert(pages).values({ albumId: bobsAlbum.id, position: 0, title: "Ceremony" });

    expect(await listPages(db, alice, bobsAlbum.id)).toBeNull();
    expect(await listPages(db, bob, bobsAlbum.id)).toHaveLength(1);
  });

  it("rejects an empty album title in the database itself", async () => {
    await expect(createAlbum(db, alice, { title: "" })).rejects.toThrow();
  });
});
