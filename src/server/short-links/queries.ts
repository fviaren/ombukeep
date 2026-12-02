import { and, eq, inArray } from "drizzle-orm";
import type { ShortCode } from "@/lib/short-code";
import { generateShortCode } from "@/lib/short-code";
import { isUuid } from "@/server/albums/queries";
import type { Database } from "@/server/db/client";
import { albums, pages, shortLinks } from "@/server/db/schema";
import type { OwnerId } from "@/server/owner";

// A clash between two random codes is very unlikely; a few retries cover it
const maxAttempts = 5;

// Short links are created the first time a page needs one (its QR code is
// shown or printed), so creating a page stays a single write. Returns the code
// for each of the owner's pages among pageIds; other pages are left out.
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
  const owned = ownedRows.map((row) => row.id);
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

export const ensureShortLink = async (db: Database, ownerId: OwnerId, pageId: string) =>
  (await ensureShortLinks(db, ownerId, [pageId])).get(pageId) ?? null;

export type ShortLinkResolution =
  | { status: "unknown" }
  | { status: "unavailable" }
  | { status: "private" }
  | { status: "owner"; albumId: string; pageId: string };

// What someone who opens /p/<code> may see (ADR 0001). Only the owner learns
// where the link points; everyone else gets the same answer for every page,
// so a code reveals nothing but "a private page exists". Viewer access with
// the album password comes in M5.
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
  if (viewer !== null && row.ownerId === viewer) {
    return { status: "owner", albumId: row.albumId, pageId: row.pageId };
  }
  return { status: "private" };
};
