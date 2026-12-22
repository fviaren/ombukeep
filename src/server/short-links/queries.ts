import { and, eq, inArray } from "drizzle-orm";
import type { ShortCode } from "@/lib/short-code";
import { generateShortCode } from "@/lib/short-code";
import type { AlbumAccess } from "@/server/access/album-access";
import { isUuid } from "@/server/albums/queries";
import type { Database } from "@/server/db/client";
import { albumMembers, albums, pages, shortLinks } from "@/server/db/schema";
import type { AlbumMembership } from "@/server/members/membership";
import type { UserId } from "@/server/user-id";

// A clash between two random codes is very unlikely; a few retries cover it
const maxAttempts = 5;

// Short links are created the first time a page needs one (its QR code is
// shown or printed, or a visitor follows a link to it), so creating a page
// stays a single write. Callers check access to the pages first.
const ensureCodes = async (db: Database, albumId: string, owned: readonly string[]) => {
  if (owned.length === 0) return new Map<string, ShortCode>();

  for (let attempt = 1; ; attempt++) {
    const existing = await db
      .select({ code: shortLinks.code, pageId: shortLinks.pageId })
      .from(shortLinks)
      .where(inArray(shortLinks.pageId, owned));
    const codes = new Map(
      existing.flatMap((row) => (row.pageId ? [[row.pageId, row.code as ShortCode] as const] : [])),
    );
    const missing = owned.filter((id) => !codes.has(id));
    if (missing.length === 0) return codes;
    if (attempt > maxAttempts) throw new Error("Couldn't create a unique short link");

    // Skips rows whose code clashed, or whose page got a code from a request
    // running at the same time; the next round picks both up
    await db
      .insert(shortLinks)
      .values(missing.map((pageId) => ({ code: generateShortCode(), pageId, albumId })))
      .onConflictDoNothing();
  }
};

// Returns the code for each of the album's pages among pageIds; pages of
// other albums are left out
export const ensureShortLinks = async (
  db: Database,
  membership: AlbumMembership,
  pageIds: readonly string[],
) => {
  const candidates = pageIds.filter(isUuid);
  if (candidates.length === 0) return new Map<string, ShortCode>();

  const rows = await db
    .select({ id: pages.id })
    .from(pages)
    .where(and(inArray(pages.id, candidates), eq(pages.albumId, membership.albumId)));
  return ensureCodes(
    db,
    membership.albumId,
    rows.map((row) => row.id),
  );
};

// Codes for every page of an album someone may see, for visitors' links
export const ensureAlbumShortLinks = async (db: Database, access: AlbumAccess) => {
  const rows = await db
    .select({ id: pages.id })
    .from(pages)
    .where(eq(pages.albumId, access.albumId));
  return ensureCodes(
    db,
    access.albumId,
    rows.map((row) => row.id),
  );
};

export const ensureShortLink = async (db: Database, membership: AlbumMembership, pageId: string) =>
  (await ensureShortLinks(db, membership, [pageId])).get(pageId) ?? null;

export type ShortLinkResolution =
  | { status: "unknown" }
  // Its page was deleted before links remembered their album
  | { status: "unavailable" }
  | { status: "album-deleted" }
  | { status: "page-deleted"; albumId: string; isMember: boolean }
  | { status: "found"; albumId: string; pageId: string; isMember: boolean };

const isMemberOf = async (db: Database, albumId: string, viewer: UserId | null) => {
  if (!viewer) return false;
  const [member] = await db
    .select({ role: albumMembers.role })
    .from(albumMembers)
    .where(and(eq(albumMembers.albumId, albumId), eq(albumMembers.userId, viewer)));
  return member !== undefined;
};

// Where /p/<code> points (ADR 0001). This stays on the server: the screen
// decides what the person may see. Without access a code reveals only that a
// private page exists, or that it or its album was deleted (ADR 0024).
export const resolveShortLink = async (
  db: Database,
  code: ShortCode,
  viewer: UserId | null,
): Promise<ShortLinkResolution> => {
  const [row] = await db
    .select({
      pageId: pages.id,
      pageAlbumId: pages.albumId,
      rememberedAlbumId: shortLinks.albumId,
      existingAlbumId: albums.id,
    })
    .from(shortLinks)
    .leftJoin(pages, eq(pages.id, shortLinks.pageId))
    .leftJoin(albums, eq(albums.id, shortLinks.albumId))
    .where(eq(shortLinks.code, code));
  if (!row) return { status: "unknown" };
  if (row.pageId && row.pageAlbumId) {
    return {
      status: "found",
      albumId: row.pageAlbumId,
      pageId: row.pageId,
      isMember: await isMemberOf(db, row.pageAlbumId, viewer),
    };
  }
  if (!row.rememberedAlbumId) return { status: "unavailable" };
  if (!row.existingAlbumId) return { status: "album-deleted" };
  return {
    status: "page-deleted",
    albumId: row.existingAlbumId,
    isMember: await isMemberOf(db, row.existingAlbumId, viewer),
  };
};
