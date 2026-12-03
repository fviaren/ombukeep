import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ShortCode } from "@/lib/short-code";
import { shortCodeSchema } from "@/lib/short-code";
import { toAlbumAccess } from "@/server/access/album-access";
import { createAlbum, deleteAlbum } from "@/server/albums/queries";
import { shortLinks, users } from "@/server/db/schema";
import type { OwnerId } from "@/server/owner";
import { toOwnerIdFromVerifiedSession } from "@/server/owner";
import { createPage, deletePage } from "@/server/pages/queries";
import { createTestDatabase, createTestUser } from "@/test/test-database";
import {
  ensureAlbumShortLinks,
  ensureShortLink,
  ensureShortLinks,
  resolveShortLink,
} from "./queries";

describe("short links", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  let alice: OwnerId;
  let bob: OwnerId;
  let albumId: string;

  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  beforeEach(async () => {
    await db.delete(shortLinks);
    await db.delete(users);
    alice = toOwnerIdFromVerifiedSession(await createTestUser(db, "alice"));
    bob = toOwnerIdFromVerifiedSession(await createTestUser(db, "bob"));
    albumId = (await createAlbum(db, alice, { title: "Biscuit", description: null })).id;
  });

  const addPage = async (title: string) => {
    const page = await createPage(db, alice, albumId, {
      title,
      description: null,
      date: null,
      stickerLabel: null,
    });
    if (!page) throw new Error("Page was not created");
    return page;
  };

  const codeFor = async (pageId: string) => {
    const code = await ensureShortLink(db, alice, pageId);
    if (!code) throw new Error("No short link");
    return code;
  };

  it("gives a page one permanent code", async () => {
    const page = await addPage("Coming home");
    const code = await codeFor(page.id);
    expect(shortCodeSchema.parse(code)).toBe(code);
    expect(await ensureShortLink(db, alice, page.id)).toBe(code);
  });

  it("creates codes for many pages at once, and different ones", async () => {
    const pages = await Promise.all(["One", "Two", "Three"].map(addPage));
    const codes = await ensureShortLinks(
      db,
      alice,
      pages.map((page) => page.id),
    );
    expect(codes.size).toBe(3);
    expect(new Set(codes.values()).size).toBe(3);
  });

  it("never creates a code for another owner's page", async () => {
    const page = await addPage("Coming home");
    expect(await ensureShortLink(db, bob, page.id)).toBeNull();
    expect(await ensureShortLink(db, alice, "not-a-uuid")).toBeNull();
    expect(await db.select().from(shortLinks)).toEqual([]);
  });

  it("tells whether the person opening it owns the page", async () => {
    const page = await addPage("Coming home");
    const code = await codeFor(page.id);
    const found = { status: "found", albumId, pageId: page.id };
    expect(await resolveShortLink(db, code, alice)).toEqual({ ...found, isOwner: true });
    expect(await resolveShortLink(db, code, bob)).toEqual({ ...found, isOwner: false });
    expect(await resolveShortLink(db, code, null)).toEqual({ ...found, isOwner: false });
  });

  it("creates codes for every page of an album someone may see", async () => {
    const pages = await Promise.all(["One", "Two"].map(addPage));
    const otherAlbum = await createAlbum(db, bob, { title: "Bob's", description: null });
    await createPage(db, bob, otherAlbum.id, {
      title: "Not this one",
      description: null,
      date: null,
      stickerLabel: null,
    });
    const codes = await ensureAlbumShortLinks(db, toAlbumAccess(albumId, "grant"));
    expect([...codes.keys()].sort()).toEqual(pages.map((page) => page.id).sort());
  });

  it("keeps the code of a deleted page, so it's never reused", async () => {
    const page = await addPage("Coming home");
    const code = await codeFor(page.id);
    await deletePage(db, alice, page.id);

    expect(await db.select().from(shortLinks)).toEqual([
      expect.objectContaining({ code, pageId: null }),
    ]);
    expect(await resolveShortLink(db, code, alice)).toEqual({ status: "unavailable" });
    expect(await resolveShortLink(db, code, null)).toEqual({ status: "unavailable" });
  });

  it("keeps the codes of a deleted album's pages", async () => {
    const code = await codeFor((await addPage("Coming home")).id);
    await deleteAlbum(db, alice, albumId);
    expect(await resolveShortLink(db, code, alice)).toEqual({ status: "unavailable" });
  });

  it("doesn't recognise codes that were never handed out", async () => {
    expect(await resolveShortLink(db, "bcdf2345" as ShortCode, alice)).toEqual({
      status: "unknown",
    });
  });
});
