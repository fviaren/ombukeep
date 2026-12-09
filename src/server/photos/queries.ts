import "server-only";
import { and, asc, eq, exists, inArray, sql, sum } from "drizzle-orm";
import { maxPhotosPerPage, storageQuotaBytes } from "@/lib/photo";
import type { AlbumAccess } from "@/server/access/album-access";
import { visiblePages } from "@/server/access/visible-pages";
import { isUuid } from "@/server/albums/album-id";
import { touchAlbum } from "@/server/albums/queries";
import type { Database } from "@/server/db/client";
import { albums, pages, photos } from "@/server/db/schema";
import type { AlbumMembership } from "@/server/members/membership";
import type { UserId } from "@/server/user-id";

type PhotoRow = typeof photos.$inferSelect;

export const toPhoto = (row: PhotoRow) => ({
  id: row.id,
  pageId: row.pageId,
  status: row.status,
  position: row.position,
  storageKey: row.storageKey,
  width: row.width,
  height: row.height,
  bytes: row.bytes,
  altText: row.altText,
  caption: row.caption,
  takenOn: row.takenOn,
});

export type Photo = ReturnType<typeof toPhoto>;

export type PhotoDetails = {
  altText: string | null;
  caption: string | null;
  // An ISO date (YYYY-MM-DD), parsed by the form before it gets here
  takenOn: string | null;
};

const photoOrder = [asc(photos.position), asc(photos.createdAt)] as const;

// A page of the album the membership proves access to (ADR 0010)
const pageInAlbum = (membership: AlbumMembership, pageId: string) =>
  and(eq(pages.id, pageId), eq(pages.albumId, membership.albumId));

// A photo whose page belongs to the album the membership proves access to, so
// a photo of another album is never found, changed or deleted
const photoInAlbum = (db: Database, membership: AlbumMembership, photoId: string) =>
  and(
    eq(photos.id, photoId),
    exists(
      db
        .select({ id: pages.id })
        .from(pages)
        .where(and(eq(pages.id, photos.pageId), eq(pages.albumId, membership.albumId))),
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
    .select({ used: sum(photos.bytes).mapWith(Number) })
    .from(photos)
    .where(eq(photos.uploadedBy, userId));
  return row?.used ?? 0;
};

export type NewPhoto = {
  storageKey: string;
  width: number;
  height: number;
  bytes: number;
  takenOn: string | null;
};

export type CreatePhotoResult =
  | { status: "created"; photo: Photo }
  | { status: "page-not-found" }
  | { status: "page-full" }
  | { status: "over-quota" };

// Starts an upload: the photo is pending until its files are checked. The
// limits are checked first; uploads running at the same moment (at most
// three, ADR 0013) can go past them by that many, which is fine for limits
// that only protect the free storage.
export const createPendingPhoto = async (
  db: Database,
  membership: AlbumMembership,
  pageId: string,
  photo: NewPhoto,
): Promise<CreatePhotoResult> => {
  if (!(await pageExists(db, membership, pageId))) return { status: "page-not-found" };

  const [onPage] = await db
    .select({ count: sql<number>`count(*)::integer` })
    .from(photos)
    .where(eq(photos.pageId, pageId));
  if ((onPage?.count ?? 0) >= maxPhotosPerPage) return { status: "page-full" };

  const used = await storageUsedBy(db, membership.userId);
  if (used + photo.bytes > storageQuotaBytes) return { status: "over-quota" };

  const [row] = await db
    .insert(photos)
    .values({
      pageId,
      uploadedBy: membership.userId,
      status: "pending",
      // New photos go last; computed in the same statement as the insert
      position: sql`(select coalesce(max(${photos.position}) + 1, 0) from ${photos} where ${photos.pageId} = ${pageId})`,
      storageKey: photo.storageKey,
      width: photo.width,
      height: photo.height,
      bytes: photo.bytes,
      takenOn: photo.takenOn,
    })
    .returning();
  if (!row) throw new Error("Photo was not created");
  return { status: "created", photo: toPhoto(row) };
};

// Called once the server has checked the stored files: only then is the
// photo shown to anyone
export const markPhotoReady = async (
  db: Database,
  membership: AlbumMembership,
  photoId: string,
) => {
  if (!isUuid(photoId)) return null;
  const [row] = await db
    .update(photos)
    .set({ status: "ready" })
    .where(and(photoInAlbum(db, membership, photoId), eq(photos.status, "pending")))
    .returning();
  if (!row) return null;
  const [page] = await db
    .select({ albumId: pages.albumId })
    .from(pages)
    .where(eq(pages.id, row.pageId));
  if (page) await touchAlbum(db, page.albumId);
  return toPhoto(row);
};

// A page's photos, in order, for members. Pending uploads are left out.
export const listPhotos = async (db: Database, membership: AlbumMembership, pageId: string) => {
  if (!(await pageExists(db, membership, pageId))) return null;
  const rows = await db
    .select()
    .from(photos)
    .where(and(eq(photos.pageId, pageId), eq(photos.status, "ready")))
    .orderBy(...photoOrder);
  return rows.map(toPhoto);
};

// How many ready photos each page of the album has; pages with none are left
// out of the map
export const countPhotosByPage = async (db: Database, membership: AlbumMembership) => {
  const rows = await db
    .select({ pageId: photos.pageId, count: sql<number>`count(*)`.mapWith(Number) })
    .from(photos)
    .innerJoin(pages, eq(pages.id, photos.pageId))
    .where(and(eq(pages.albumId, membership.albumId), eq(photos.status, "ready")))
    .groupBy(photos.pageId);
  return new Map(rows.map((row) => [row.pageId, row.count]));
};

export const findPhoto = async (db: Database, membership: AlbumMembership, photoId: string) => {
  if (!isUuid(photoId)) return null;
  const [row] = await db
    .select()
    .from(photos)
    .where(photoInAlbum(db, membership, photoId));
  return row ? toPhoto(row) : null;
};

export const updatePhotoDetails = async (
  db: Database,
  membership: AlbumMembership,
  photoId: string,
  details: PhotoDetails,
) => {
  if (!isUuid(photoId)) return null;
  const [row] = await db
    .update(photos)
    .set({ altText: details.altText, caption: details.caption, takenOn: details.takenOn })
    .where(photoInAlbum(db, membership, photoId))
    .returning();
  return row ? toPhoto(row) : null;
};

export type PhotoMoveResult =
  { status: "moved"; position: number; total: number } | { status: "not-found" };

// Moves a photo to a position counted from 1 ("Move to 3", ADR 0015). Out of
// range positions move it to the nearest end.
export const movePhoto = async (
  db: Database,
  membership: AlbumMembership,
  photoId: string,
  toPosition: number,
): Promise<PhotoMoveResult> => {
  const photo = await findPhoto(db, membership, photoId);
  if (!photo || photo.status !== "ready") return { status: "not-found" };

  const ordered = (
    await db
      .select({ id: photos.id })
      .from(photos)
      .where(and(eq(photos.pageId, photo.pageId), eq(photos.status, "ready")))
      .orderBy(...photoOrder)
  ).map((row) => row.id);
  const rest = ordered.filter((id) => id !== photo.id);
  const index = Math.min(Math.max(Math.trunc(toPosition) - 1, 0), rest.length);
  const next = [...rest.slice(0, index), photo.id, ...rest.slice(index)];

  // One statement renumbers the whole page, so a failure can't leave it half
  // done (Neon's HTTP driver has no multi-step transactions, ADR 0008)
  const cases = sql.join(
    next.map((id, position) => sql`when ${photos.id} = ${id} then ${position}::integer`),
    sql` `,
  );
  await db
    .update(photos)
    .set({ position: sql`case ${cases} else ${photos.position} end` })
    .where(inArray(photos.id, next));
  await touchAlbum(db, membership.albumId);
  return { status: "moved", position: index + 1, total: next.length };
};

// Deletes the photo's row and returns its storage key, so the caller removes
// its files right away (ADR 0005). A page whose cover it was falls back to its
// first photo.
export const deletePhoto = async (db: Database, membership: AlbumMembership, photoId: string) => {
  if (!isUuid(photoId)) return null;
  const [row] = await db
    .delete(photos)
    .where(photoInAlbum(db, membership, photoId))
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
            .select({ id: photos.id })
            .from(photos)
            .where(
              and(eq(photos.id, photoId), eq(photos.pageId, pageId), eq(photos.status, "ready")),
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
export const listVisitorPhotos = async (db: Database, access: AlbumAccess, pageId: string) => {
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
    .from(photos)
    .where(and(eq(photos.pageId, page.id), eq(photos.status, "ready")))
    .orderBy(...photoOrder);
  return rows.map(toPhoto);
};
