import "server-only";
import { and, asc, eq, exists, inArray, sql, sum } from "drizzle-orm";
import { maxItemsPerPage, storageQuotaBytes } from "@/lib/media";
import type { AlbumAccess } from "@/server/access/album-access";
import { visiblePages } from "@/server/access/visible-pages";
import { isUuid } from "@/server/albums/album-id";
import { touchAlbum } from "@/server/albums/queries";
import type { Database } from "@/server/db/client";
import { albums, pages, mediaItems } from "@/server/db/schema";
import type { AlbumMembership } from "@/server/members/membership";
import type { UserId } from "@/server/user-id";

type MediaItemRow = typeof mediaItems.$inferSelect;

export const toMediaItem = (row: MediaItemRow) => ({
  id: row.id,
  pageId: row.pageId,
  kind: row.kind,
  status: row.status,
  position: row.position,
  storageKey: row.storageKey,
  width: row.width,
  height: row.height,
  bytes: row.bytes,
  altText: row.altText,
  caption: row.caption,
  takenOn: row.takenOn,
  durationMs: row.durationMs,
});

export type MediaItem = ReturnType<typeof toMediaItem>;

export type MediaItemDetails = {
  altText: string | null;
  caption: string | null;
  // An ISO date (YYYY-MM-DD), parsed by the form before it gets here
  takenOn: string | null;
};

const itemOrder = [asc(mediaItems.position), asc(mediaItems.createdAt)] as const;

// A page of the album the membership proves access to (ADR 0010)
const pageInAlbum = (membership: AlbumMembership, pageId: string) =>
  and(eq(pages.id, pageId), eq(pages.albumId, membership.albumId));

// An item whose page belongs to the album the membership proves access to, so
// an item of another album is never found, changed or deleted
const itemInAlbum = (db: Database, membership: AlbumMembership, photoId: string) =>
  and(
    eq(mediaItems.id, photoId),
    exists(
      db
        .select({ id: pages.id })
        .from(pages)
        .where(and(eq(pages.id, mediaItems.pageId), eq(pages.albumId, membership.albumId))),
    ),
  );

const pageExists = async (db: Database, membership: AlbumMembership, pageId: string) => {
  if (!isUuid(pageId)) return false;
  const [row] = await db
    .select({ id: pages.id })
    .from(pages)
    .where(pageInAlbum(membership, pageId));
  return Boolean(row);
};

// Everything an account's photos take up, pending uploads included, in every
// album (ADR 0013)
export const storageUsedBy = async (db: Database, userId: UserId) => {
  const [row] = await db
    .select({ used: sum(mediaItems.bytes).mapWith(Number) })
    .from(mediaItems)
    .where(eq(mediaItems.uploadedBy, userId));
  return row?.used ?? 0;
};

export type NewMediaItem = {
  storageKey: string;
  width: number;
  height: number;
  bytes: number;
  takenOn: string | null;
  // Only videos have one, so it also says which kind the item is
  durationMs?: number;
};

export type CreateItemResult =
  | { status: "created"; item: MediaItem }
  | { status: "page-not-found" }
  | { status: "page-full" }
  | { status: "over-quota" };

// Starts an upload: the photo is pending until its files are checked. The
// limits are checked first; uploads running at the same moment (at most
// three, ADR 0013) can go past them by that many, which is fine for limits
// that only protect the free storage.
export const createPendingItem = async (
  db: Database,
  membership: AlbumMembership,
  pageId: string,
  photo: NewMediaItem,
): Promise<CreateItemResult> => {
  if (!(await pageExists(db, membership, pageId))) return { status: "page-not-found" };

  const [onPage] = await db
    .select({ count: sql<number>`count(*)::integer` })
    .from(mediaItems)
    .where(eq(mediaItems.pageId, pageId));
  if ((onPage?.count ?? 0) >= maxItemsPerPage) return { status: "page-full" };

  const used = await storageUsedBy(db, membership.userId);
  if (used + photo.bytes > storageQuotaBytes) return { status: "over-quota" };

  const [row] = await db
    .insert(mediaItems)
    .values({
      pageId,
      uploadedBy: membership.userId,
      status: "pending",
      // New photos go last; computed in the same statement as the insert
      position: sql`(select coalesce(max(${mediaItems.position}) + 1, 0) from ${mediaItems} where ${mediaItems.pageId} = ${pageId})`,
      storageKey: photo.storageKey,
      width: photo.width,
      height: photo.height,
      bytes: photo.bytes,
      takenOn: photo.takenOn,
      kind: photo.durationMs === undefined ? "photo" : "video",
      durationMs: photo.durationMs,
    })
    .returning();
  if (!row) throw new Error("Photo was not created");
  return { status: "created", item: toMediaItem(row) };
};

// Called once the server has checked the stored files: only then is the
// photo shown to anyone
export const markItemReady = async (db: Database, membership: AlbumMembership, photoId: string) => {
  if (!isUuid(photoId)) return null;
  const [row] = await db
    .update(mediaItems)
    .set({ status: "ready" })
    .where(and(itemInAlbum(db, membership, photoId), eq(mediaItems.status, "pending")))
    .returning();
  if (!row) return null;
  const [page] = await db
    .select({ albumId: pages.albumId })
    .from(pages)
    .where(eq(pages.id, row.pageId));
  if (page) await touchAlbum(db, page.albumId);
  return toMediaItem(row);
};

// A page's photos, in order, for members. Pending uploads are left out.
export const listItems = async (db: Database, membership: AlbumMembership, pageId: string) => {
  if (!(await pageExists(db, membership, pageId))) return null;
  const rows = await db
    .select()
    .from(mediaItems)
    .where(and(eq(mediaItems.pageId, pageId), eq(mediaItems.status, "ready")))
    .orderBy(...itemOrder);
  return rows.map(toMediaItem);
};

// How many ready photos each page of the album has; pages with none are left
// out of the map
export const countItemsByPage = async (db: Database, membership: AlbumMembership) => {
  const rows = await db
    .select({ pageId: mediaItems.pageId, count: sql<number>`count(*)`.mapWith(Number) })
    .from(mediaItems)
    .innerJoin(pages, eq(pages.id, mediaItems.pageId))
    .where(and(eq(pages.albumId, membership.albumId), eq(mediaItems.status, "ready")))
    .groupBy(mediaItems.pageId);
  return new Map(rows.map((row) => [row.pageId, row.count]));
};

export const findItem = async (db: Database, membership: AlbumMembership, photoId: string) => {
  if (!isUuid(photoId)) return null;
  const [row] = await db
    .select()
    .from(mediaItems)
    .where(itemInAlbum(db, membership, photoId));
  return row ? toMediaItem(row) : null;
};

export const updateItemDetails = async (
  db: Database,
  membership: AlbumMembership,
  photoId: string,
  details: MediaItemDetails,
) => {
  if (!isUuid(photoId)) return null;
  const [row] = await db
    .update(mediaItems)
    .set({ altText: details.altText, caption: details.caption, takenOn: details.takenOn })
    .where(itemInAlbum(db, membership, photoId))
    .returning();
  return row ? toMediaItem(row) : null;
};

export type ItemMoveResult =
  { status: "moved"; position: number; total: number } | { status: "not-found" };

// Moves a photo to a position counted from 1 ("Move to 3", ADR 0015). Out of
// range positions move it to the nearest end.
export const moveItem = async (
  db: Database,
  membership: AlbumMembership,
  photoId: string,
  toPosition: number,
): Promise<ItemMoveResult> => {
  const photo = await findItem(db, membership, photoId);
  if (!photo || photo.status !== "ready") return { status: "not-found" };

  const ordered = (
    await db
      .select({ id: mediaItems.id })
      .from(mediaItems)
      .where(and(eq(mediaItems.pageId, photo.pageId), eq(mediaItems.status, "ready")))
      .orderBy(...itemOrder)
  ).map((row) => row.id);
  const rest = ordered.filter((id) => id !== photo.id);
  const index = Math.min(Math.max(Math.trunc(toPosition) - 1, 0), rest.length);
  const next = [...rest.slice(0, index), photo.id, ...rest.slice(index)];

  // One statement renumbers the whole page, so a failure can't leave it half
  // done (Neon's HTTP driver has no multi-step transactions, ADR 0008)
  const cases = sql.join(
    next.map((id, position) => sql`when ${mediaItems.id} = ${id} then ${position}::integer`),
    sql` `,
  );
  await db
    .update(mediaItems)
    .set({ position: sql`case ${cases} else ${mediaItems.position} end` })
    .where(inArray(mediaItems.id, next));
  await touchAlbum(db, membership.albumId);
  return { status: "moved", position: index + 1, total: next.length };
};

// Deletes the photo's row and returns its storage key, so the caller removes
// its files right away (ADR 0005). A page whose cover it was falls back to its
// first photo.
export const deleteItem = async (db: Database, membership: AlbumMembership, photoId: string) => {
  if (!isUuid(photoId)) return null;
  const [row] = await db
    .delete(mediaItems)
    .where(itemInAlbum(db, membership, photoId))
    .returning();
  if (!row) return null;
  await touchAlbum(db, membership.albumId);
  return { storageKey: row.storageKey };
};

// Chooses a page's cover, or clears the choice. Only a ready photo of that
// same page can be its cover.
export const setPageCover = async (
  db: Database,
  membership: AlbumMembership,
  pageId: string,
  photoId: string | null,
) => {
  if (!isUuid(pageId) || (photoId !== null && !isUuid(photoId))) return false;
  const photoOnPage =
    photoId === null
      ? undefined
      : exists(
          db
            .select({ id: mediaItems.id })
            .from(mediaItems)
            .where(
              and(
                eq(mediaItems.id, photoId),
                eq(mediaItems.pageId, pageId),
                eq(mediaItems.status, "ready"),
              ),
            ),
        );
  const updated = await db
    .update(pages)
    .set({ coverPhotoId: photoId })
    .where(and(pageInAlbum(membership, pageId), photoOnPage))
    .returning();
  return updated.length > 0;
};

// Chooses which page's cover is the album's, or clears the choice. Only a
// page of the same album can be chosen.
export const setAlbumCover = async (
  db: Database,
  membership: AlbumMembership,
  pageId: string | null,
) => {
  if (pageId !== null && !(await pageExists(db, membership, pageId))) return false;
  const updated = await db
    .update(albums)
    .set({ coverPageId: pageId })
    .where(eq(albums.id, membership.albumId))
    .returning();
  return updated.length > 0;
};

// A page's photos for a visitor: only on a page their audiences may see
// (ADR 0011, ADR 0013), and only ready ones. Null for any other page, the
// same answer as for one that doesn't exist. Links to the files are signed
// only after this check.
export const listVisitorItems = async (db: Database, access: AlbumAccess, pageId: string) => {
  if (!isUuid(pageId)) return null;
  const [page] = await db
    .select({ id: pages.id })
    .from(pages)
    .where(
      and(eq(pages.id, pageId), eq(pages.albumId, access.albumId), visiblePages(db, access.scope)),
    );
  if (!page) return null;
  const rows = await db
    .select()
    .from(mediaItems)
    .where(and(eq(mediaItems.pageId, page.id), eq(mediaItems.status, "ready")))
    .orderBy(...itemOrder);
  return rows.map(toMediaItem);
};
