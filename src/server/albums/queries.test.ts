import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seenByEveryone } from "@/lib/audience";
import { eq } from "drizzle-orm";
import { albums, users } from "@/server/db/schema";
import { findMembership, findOwnership } from "@/server/members/membership";
import { createPage } from "@/server/pages/queries";
import type { UserId } from "@/server/user-id";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import { addTestMember, createTestDatabase, createTestUser } from "@/test/test-database";
import { createAlbum, deleteAlbum, findAlbum, listAlbums, updateAlbum } from "./queries";

describe("albums and their members", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  let alice: UserId;
  let bob: UserId;

  // Starting PGlite takes a few seconds, so one database serves the whole file
  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  beforeEach(async () => {
    // Deleting an account keeps albums with no owner left until account
    // deletion is built (ADR 0010), so albums are cleared too
    await db.delete(albums);
    await db.delete(users);
    alice = toUserIdFromVerifiedSession(await createTestUser(db, "alice"));
    bob = toUserIdFromVerifiedSession(await createTestUser(db, "bob"));
  });

  it("makes the creator the album's owner", async () => {
    const { album } = await createAlbum(db, alice, { title: "Alice's trip", description: null });

    expect((await findMembership(db, alice, album.id))?.role).toBe("owner");
    expect(await findOwnership(db, alice, album.id)).not.toBeNull();
    expect(album.createdBy).toBe(alice);
  });

  it("lists only the albums someone belongs to, with role and page count", async () => {
    const trip = await createAlbum(db, alice, { title: "Alice's trip", description: null });
    await createPage(db, trip.ownership, {
      title: "Day one",
      description: null,
      date: null,
      stickerLabel: null,
      seenBy: seenByEveryone,
    });
    const wedding = await createAlbum(db, bob, { title: "Bob's wedding", description: null });
    await createAlbum(db, bob, { title: "Bob's dog", description: null });
    await addTestMember(db, wedding.album.id, alice, "editor");

    const aliceAlbums = await listAlbums(db, alice);

    expect(aliceAlbums.map((album) => [album.title, album.role, album.pageCount]).sort()).toEqual([
      ["Alice's trip", "owner", 1],
      ["Bob's wedding", "editor", 0],
    ]);
  });

  it("gives no membership to someone who doesn't belong to the album", async () => {
    const { album } = await createAlbum(db, bob, { title: "Bob's wedding", description: null });

    expect(await findMembership(db, alice, album.id)).toBeNull();
    expect(await findOwnership(db, alice, album.id)).toBeNull();
  });

  it("treats an ID that isn't a UUID as not found", async () => {
    expect(await findMembership(db, alice, "not-a-uuid")).toBeNull();
    expect(await findMembership(db, alice, "1 or 1=1")).toBeNull();
  });

  it("lets an editor see and change the album, but never as an owner", async () => {
    const { album } = await createAlbum(db, bob, { title: "Bob's wedding", description: null });
    await addTestMember(db, album.id, alice, "editor");

    const membership = await findMembership(db, alice, album.id);
    if (!membership) throw new Error("Alice should be a member");
    expect(membership.role).toBe("editor");
    expect(await findOwnership(db, alice, album.id)).toBeNull();

    expect((await findAlbum(db, membership))?.title).toBe("Bob's wedding");
    const updated = await updateAlbum(db, membership, {
      title: "Our wedding",
      description: "Saturday",
    });
    expect(updated?.title).toBe("Our wedding");
  });

  it("deletes an album with everything in it, through an ownership", async () => {
    const { album, ownership } = await createAlbum(db, alice, {
      title: "Draft",
      description: null,
    });
    await addTestMember(db, album.id, bob, "editor");

    expect(await deleteAlbum(db, ownership)).toEqual({ storageKeys: [] });
    expect(await findMembership(db, alice, album.id)).toBeNull();
    expect(await findMembership(db, bob, album.id)).toBeNull();
    expect(await listAlbums(db, bob)).toEqual([]);
  });

  it("keeps the album when the account that created it is deleted, if others own it", async () => {
    const { album } = await createAlbum(db, alice, { title: "Shared", description: null });
    await addTestMember(db, album.id, bob, "owner");

    await db.delete(users).where(eq(users.id, alice));

    const ownership = await findOwnership(db, bob, album.id);
    if (!ownership) throw new Error("Bob should still own the album");
    expect((await findAlbum(db, ownership))?.createdBy).toBeNull();
  });

  it("rejects an empty album title in the database itself", async () => {
    await expect(createAlbum(db, alice, { title: "", description: null })).rejects.toThrow();
  });
});
