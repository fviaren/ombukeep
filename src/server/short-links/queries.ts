import { and, eq, inArray } from "drizzle-orm";
import type { ShortCode } from "@/lib/short-code";
import { generateShortCode } from "@/lib/short-code";
import type { AlbumAccess } from "@/server/access/album-access";
import { isUuid } from "@/server/albums/queries";
import type { Database } from "@/server/db/client";
import { albums, pages, shortLinks } from "@/server/db/schema";
import type { OwnerId } from "@/server/owner";

// A clash between two random codes is very unlikely; a few retries cover it
const maxAttempts = 5;

// Short links are created the first time a page needs one (its QR code is
// shown or printed, or a visitor follows a link to it), so creating a page
// stays a single write. Callers check access to the pages first.
const ensureCodes = async (db: Database, owned: readonly string[]) => {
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
      .values(missing.map((pageId) => ({ code: generateShortCode(), pageId })))
      .onConflictDoNothing();
  }
};

// Returns the code for each of the owner's pages among pageIds; other pages
// are left out
export const ensureShortLinks = async (
  db: Database,
  ownerId: OwnerId,
  pageIds: readonly string[],
) => {
  const candidates = pageIds.filter(isUuid);
  if (candidates.length === 0) return new Map<string, ShortCode>();

  const ownedRows = await db
    .select({ id: pages.id })
    .from(pages)
    .innerJoin(albums, eq(albums.id, pages.albumId))
    .where(and(inArray(pages.id, candidates), eq(albums.ownerId, ownerId)));
  return ensureCodes(
    db,
    ownedRows.map((row) => row.id),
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
    rows.map((row) => row.id),
  );
};

export const ensureShortLink = async (db: Database, ownerId: OwnerId, pageId: string) =>
  (await ensureShortLinks(db, ownerId, [pageId])).get(pageId) ?? null;

export type ShortLinkResolution =
  | { status: "unknown" }
  | { status: "unavailable" }
  | { status: "found"; albumId: string; pageId: string; isOwner: boolean };

// Where /p/<code> points (ADR 0001). This stays on the server: the screen
// decides what the person may see, and without access everyone gets the same
// answer for every page, so a code reveals nothing but "a private page
// exists".
export const resolveShortLink = async (
  db: Database,
  code: ShortCode,
  viewer: OwnerId | null,
): Promise<ShortLinkResolution> => {
  const [row] = await db
    .select({ pageId: pages.id, albumId: pages.albumId, ownerId: albums.ownerId })
    .from(shortLinks)
    .leftJoin(pages, eq(pages.id, shortLinks.pageId))
    .leftJoin(albums, eq(albums.id, pages.albumId))
    .where(eq(shortLinks.code, code));
  if (!row) return { status: "unknown" };
  if (!row.pageId || !row.albumId) return { status: "unavailable" };
  return {
    status: "found",
    albumId: row.albumId,
    pageId: row.pageId,
    isOwner: viewer !== null && row.ownerId === viewer,
  };
};
