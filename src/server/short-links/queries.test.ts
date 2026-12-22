import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seenByEveryone } from "@/lib/audience";
import type { ShortCode } from "@/lib/short-code";
import { shortCodeSchema } from "@/lib/short-code";
import { toAlbumAccess } from "@/server/access/album-access";
import { createAlbum, deleteAlbum } from "@/server/albums/queries";
import { albums, shortLinks, users } from "@/server/db/schema";
import type { OwnerMembership } from "@/server/members/membership";
import { createPage, deletePage } from "@/server/pages/queries";
import type { UserId } from "@/server/user-id";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import { addTestMember, createTestDatabase, createTestUser } from "@/test/test-database";
import {
  ensureAlbumShortLinks,
  ensureShortLink,
  ensureShortLinks,
  resolveShortLink,
} from "./queries";

describe("short links", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  let alice: UserId;
  let bob: UserId;
  let album: OwnerMembership;
  let bobsAlbum: OwnerMembership;
  let albumId: string;

  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  beforeEach(async () => {
    await db.delete(shortLinks);
    // Deleting an account keeps albums with no owner left until account
    // deletion is built (ADR 0010), so albums are cleared too
    await db.delete(albums);
    await db.delete(users);
    alice = toUserIdFromVerifiedSession(await createTestUser(db, "alice"));
    bob = toUserIdFromVerifiedSession(await createTestUser(db, "bob"));
    album = (await createAlbum(db, alice, { title: "Biscuit", description: null })).ownership;
    bobsAlbum = (await createAlbum(db, bob, { title: "Bob's", description: null })).ownership;
    albumId = album.albumId;
  });

  const addPage = async (title: string) => {
    const page = await createPage(db, album, {
      title,
      description: null,
      date: null,
      stickerLabel: null,
      seenBy: seenByEveryone,
    });
    if (!page) throw new Error("Page was not created");
    return page;
  };

  const codeFor = async (pageId: string) => {
    const code = await ensureShortLink(db, album, pageId);
    if (!code) throw new Error("No short link");
    return code;
  };

  it("gives a page one permanent code", async () => {
    const page = await addPage("Coming home");
    const code = await codeFor(page.id);
    expect(shortCodeSchema.parse(code)).toBe(code);
    expect(await ensureShortLink(db, album, page.id)).toBe(code);
  });

  it("creates codes for many pages at once, and different ones", async () => {
    const pages = await Promise.all(["One", "Two", "Three"].map(addPage));
    const codes = await ensureShortLinks(
      db,
      album,
      pages.map((page) => page.id),
    );
    expect(codes.size).toBe(3);
    expect(new Set(codes.values()).size).toBe(3);
  });

  it("never creates a code for a page in another album", async () => {
    const page = await addPage("Coming home");
    expect(await ensureShortLink(db, bobsAlbum, page.id)).toBeNull();
    expect(await ensureShortLink(db, album, "not-a-uuid")).toBeNull();
    expect(await db.select().from(shortLinks)).toEqual([]);
  });

  it("tells whether the person opening it is a member of the album", async () => {
    const page = await addPage("Coming home");
    const code = await codeFor(page.id);
    const found = { status: "found", albumId, pageId: page.id };
    expect(await resolveShortLink(db, code, alice)).toEqual({ ...found, isMember: true });
    expect(await resolveShortLink(db, code, bob)).toEqual({ ...found, isMember: false });
    expect(await resolveShortLink(db, code, null)).toEqual({ ...found, isMember: false });

    await addTestMember(db, albumId, bob, "editor");
    expect(await resolveShortLink(db, code, bob)).toEqual({ ...found, isMember: true });
  });

  it("creates codes for every page of an album someone may see", async () => {
    const pages = await Promise.all(["One", "Two"].map(addPage));
    await createPage(db, bobsAlbum, {
      title: "Not this one",
      description: null,
      date: null,
      stickerLabel: null,
      seenBy: seenByEveryone,
    });
    const codes = await ensureAlbumShortLinks(db, toAlbumAccess(albumId, "grant", { kind: "all" }));
    expect([...codes.keys()].sort()).toEqual(pages.map((page) => page.id).sort());
  });

  it("keeps the code of a deleted page, so it's never reused", async () => {
    const page = await addPage("Coming home");
    const code = await codeFor(page.id);
    await deletePage(db, album, page.id);

    expect(await db.select().from(shortLinks)).toEqual([
      expect.objectContaining({ code, pageId: null }),
    ]);
    // It leads to the album from now on (ADR 0024)
    const deleted = { status: "page-deleted", albumId };
    expect(await resolveShortLink(db, code, alice)).toEqual({ ...deleted, isMember: true });
    expect(await resolveShortLink(db, code, bob)).toEqual({ ...deleted, isMember: false });
    expect(await resolveShortLink(db, code, null)).toEqual({ ...deleted, isMember: false });
  });

  it("remembers the album of a code made before links did", async () => {
    const page = await addPage("Coming home");
    const code = await codeFor(page.id);
    await db.update(shortLinks).set({ albumId: null });
    expect(await resolveShortLink(db, code, null)).toMatchObject({ status: "found", albumId });

    // Another album's member can't delete the page, or claim its code
    expect(await deletePage(db, bobsAlbum, page.id)).toBeNull();
    expect(await db.select().from(shortLinks)).toEqual([
      expect.objectContaining({ albumId: null }),
    ]);
    await deletePage(db, album, page.id);
    expect(await resolveShortLink(db, code, null)).toMatchObject({
      status: "page-deleted",
      albumId,
    });
  });

  it("can't trace a page deleted before links remembered their album", async () => {
    const page = await addPage("Coming home");
    const code = await codeFor(page.id);
    await deletePage(db, album, page.id);
    await db.update(shortLinks).set({ albumId: null });
    expect(await resolveShortLink(db, code, alice)).toEqual({ status: "unavailable" });
  });

  it("fills in the album of existing codes when the database is updated", async () => {
    const page = await addPage("Coming home");
    const kept = await codeFor(page.id);
    const gone = await addPage("Long gone");
    const goneCode = await codeFor(gone.id);
    await deletePage(db, album, gone.id);
    await db.update(shortLinks).set({ albumId: null });

    const migration = readFileSync("drizzle/0012_short_link_albums.sql", "utf8");
    const [, fillIn = ""] = migration.split("--> statement-breakpoint");
    await db.execute(sql.raw(fillIn));
    expect(await db.select().from(shortLinks)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: kept, albumId }),
        expect.objectContaining({ code: goneCode, albumId: null }),
      ]),
    );
  });

  it("keeps the codes of a deleted album's pages", async () => {
    const code = await codeFor((await addPage("Coming home")).id);
    await deleteAlbum(db, album);
    expect(await resolveShortLink(db, code, alice)).toEqual({ status: "album-deleted" });
  });

  it("doesn't recognise codes that were never handed out", async () => {
    expect(await resolveShortLink(db, "bcdf2345" as ShortCode, alice)).toEqual({
      status: "unknown",
    });
  });
});
