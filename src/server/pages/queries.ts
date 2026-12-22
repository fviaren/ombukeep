import { and, asc, desc, eq, gt, inArray, lt, sql } from "drizzle-orm";
import type { PageSeenBy } from "@/lib/audience";
import type { PartialDate } from "@/lib/partial-date";
import { fromDateColumns, toDateColumns } from "@/lib/partial-date";
import { isUuid, touchAlbum } from "@/server/albums/queries";
import type { Database } from "@/server/db/client";
import { albumAudiences, pageAudiences, pages, mediaItems, shortLinks } from "@/server/db/schema";
import type { AlbumMembership } from "@/server/members/membership";

export type PageInput = {
  title: string;
  description: string | null;
  date: PartialDate | null;
  stickerLabel: string | null;
  // Required, so an update that forgets it can't open a limited page to
  // everyone (ADR 0011)
  seenBy: PageSeenBy;
};

type PageRow = typeof pages.$inferSelect;

// Database rows are parsed into a PartialDate at this boundary
export const toPage = (row: PageRow) => ({
  id: row.id,
  albumId: row.albumId,
  position: row.position,
  title: row.title,
  description: row.description,
  date: fromDateColumns(row),
  stickerLabel: row.stickerLabel,
  visibility: row.visibility,
  // The photo members chose as the cover; null means the first photo (ADR 0013)
  coverPhotoId: row.coverPhotoId,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

export type Page = ReturnType<typeof toPage>;

// Every query is limited to the album the membership proves access to, so a
// page of another album is never found, changed or deleted (ADR 0010)
const inAlbum = (membership: AlbumMembership, pageId: string) =>
  and(eq(pages.id, pageId), eq(pages.albumId, membership.albumId));

export const listPages = async (db: Database, membership: AlbumMembership) => {
  const rows = await db
    .select()
    .from(pages)
    .where(eq(pages.albumId, membership.albumId))
    .orderBy(asc(pages.position));
  return rows.map(toPage);
};

export const findPage = async (db: Database, membership: AlbumMembership, pageId: string) => {
  if (!isUuid(pageId)) return null;
  const [row] = await db.select().from(pages).where(inAlbum(membership, pageId));
  return row ? toPage(row) : null;
};

// Replaces the audiences a page is limited to. Only the album's own audiences
// are stored. The page's visibility is written first, so while this runs a
// limited page is hidden rather than shown to everyone (ADR 0011).
const replacePageAudiences = async (
  db: Database,
  membership: AlbumMembership,
  pageId: string,
  seenBy: PageSeenBy,
) => {
  await db.delete(pageAudiences).where(eq(pageAudiences.pageId, pageId));
  if (seenBy.visibility === "everyone") return;
  const ownAudiences = await db
    .select({ id: albumAudiences.id })
    .from(albumAudiences)
    .where(
      and(
        eq(albumAudiences.albumId, membership.albumId),
        inArray(albumAudiences.id, seenBy.audienceIds.filter(isUuid)),
      ),
    );
  if (ownAudiences.length === 0) return;
  await db
    .insert(pageAudiences)
    .values(ownAudiences.map((audience) => ({ pageId, audienceId: audience.id })));
};

// The audiences a page is limited to; empty for pages for everyone
export const listPageAudienceIds = async (
  db: Database,
  membership: AlbumMembership,
  pageIds: readonly string[],
) => {
  const ids = pageIds.filter(isUuid);
  const rows =
    ids.length === 0
      ? []
      : await db
          .select({ pageId: pageAudiences.pageId, audienceId: pageAudiences.audienceId })
          .from(pageAudiences)
          .innerJoin(pages, eq(pages.id, pageAudiences.pageId))
          .where(and(eq(pages.albumId, membership.albumId), inArray(pageAudiences.pageId, ids)));
  const byPage = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const row of rows) byPage.get(row.pageId)?.push(row.audienceId);
  return byPage;
};

export const createPage = async (db: Database, membership: AlbumMembership, page: PageInput) => {
  const album = { id: membership.albumId };
  const [row] = await db
    .insert(pages)
    .values({
      albumId: album.id,
      // New pages go last; computed in the same statement as the insert
      position: sql`(select coalesce(max(${pages.position}) + 1, 0) from ${pages} where ${pages.albumId} = ${album.id})`,
      title: page.title,
      description: page.description,
      stickerLabel: page.stickerLabel,
      visibility: page.seenBy.visibility,
      ...toDateColumns(page.date),
    })
    .returning();
  if (!row) throw new Error("Page was not created");
  await replacePageAudiences(db, membership, row.id, page.seenBy);
  await touchAlbum(db, album.id);
  return toPage(row);
};

export const updatePage = async (
  db: Database,
  membership: AlbumMembership,
  pageId: string,
  page: PageInput,
) => {
  if (!isUuid(pageId)) return null;
  const [row] = await db
    .update(pages)
    .set({
      title: page.title,
      description: page.description,
      stickerLabel: page.stickerLabel,
      visibility: page.seenBy.visibility,
      ...toDateColumns(page.date),
    })
    .where(inAlbum(membership, pageId))
    .returning();
  if (!row) return null;
  await replacePageAudiences(db, membership, row.id, page.seenBy);
  await touchAlbum(db, row.albumId);
  return toPage(row);
};

// Deletes the page and its photos' rows, and returns the photos' storage keys
// so the caller removes their files right away (ADR 0005). The photos are
// deleted first, because a cascade wouldn't say which files they had.
export const deletePage = async (db: Database, membership: AlbumMembership, pageId: string) => {
  if (!isUuid(pageId)) return null;
  const deletedPhotos = await db
    .delete(mediaItems)
    .where(
      inArray(
        mediaItems.pageId,
        db.select({ id: pages.id }).from(pages).where(inAlbum(membership, pageId)),
      ),
    )
    .returning();
  // Its printed code leads to the album from now on (ADR 0024). New codes
  // already know their album; this covers one created while the version that
  // records it was being released.
  await db
    .update(shortLinks)
    .set({ albumId: membership.albumId })
    .where(
      inArray(
        shortLinks.pageId,
        db.select({ id: pages.id }).from(pages).where(inAlbum(membership, pageId)),
      ),
    );
  const deleted = await db.delete(pages).where(inAlbum(membership, pageId)).returning();
  const [first] = deleted;
  if (!first) return null;
  await touchAlbum(db, first.albumId);
  return { storageKeys: deletedPhotos.map((photo) => photo.storageKey) };
};

export type MoveDirection = "up" | "down";

export type MoveResult =
  | { status: "moved"; position: number; total: number }
  | { status: "at-edge" }
  | { status: "not-found" };

export const movePage = async (
  db: Database,
  membership: AlbumMembership,
  pageId: string,
  direction: MoveDirection,
): Promise<MoveResult> => {
  const page = await findPage(db, membership, pageId);
  if (!page) return { status: "not-found" };

  const [neighbour] = await db
    .select({ id: pages.id, position: pages.position })
    .from(pages)
    .where(
      and(
        eq(pages.albumId, page.albumId),
        direction === "up" ? lt(pages.position, page.position) : gt(pages.position, page.position),
      ),
    )
    .orderBy(direction === "up" ? desc(pages.position) : asc(pages.position))
    .limit(1);
  if (!neighbour) return { status: "at-edge" };

  // One statement swaps both positions, so a failure can't leave them half
  // swapped (Neon's HTTP driver has no multi-step transactions, ADR 0008)
  await db
    .update(pages)
    .set({
      position: sql`case when ${pages.id} = ${page.id} then ${neighbour.position}::integer else ${page.position}::integer end`,
    })
    .where(inArray(pages.id, [page.id, neighbour.id]));
  await touchAlbum(db, page.albumId);

  const ordered = await db
    .select({ id: pages.id })
    .from(pages)
    .where(eq(pages.albumId, page.albumId))
    .orderBy(asc(pages.position));
  return {
    status: "moved",
    position: ordered.findIndex((row) => row.id === page.id) + 1,
    total: ordered.length,
  };
};
