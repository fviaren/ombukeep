import { and, asc, desc, eq, gt, inArray, lt, sql } from "drizzle-orm";
import type { PartialDate } from "@/lib/partial-date";
import { fromDateColumns, toDateColumns } from "@/lib/partial-date";
import { findAlbum, isUuid, touchAlbum } from "@/server/albums/queries";
import type { Database } from "@/server/db/client";
import { albums, pages } from "@/server/db/schema";
import type { OwnerId } from "@/server/owner";

export type PageInput = {
  title: string;
  description: string | null;
  date: PartialDate | null;
  stickerLabel: string | null;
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
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

export type Page = ReturnType<typeof toPage>;

const ownedAlbumIds = (db: Database, ownerId: OwnerId) =>
  db.select({ id: albums.id }).from(albums).where(eq(albums.ownerId, ownerId));

export const listPages = async (db: Database, ownerId: OwnerId, albumId: string) => {
  const album = await findAlbum(db, ownerId, albumId);
  if (!album) return null;
  const rows = await db
    .select()
    .from(pages)
    .where(eq(pages.albumId, album.id))
    .orderBy(asc(pages.position));
  return rows.map(toPage);
};

export const findPage = async (db: Database, ownerId: OwnerId, pageId: string) => {
  if (!isUuid(pageId)) return null;
  const [row] = await db
    .select()
    .from(pages)
    .where(and(eq(pages.id, pageId), inArray(pages.albumId, ownedAlbumIds(db, ownerId))));
  return row ? toPage(row) : null;
};

export const createPage = async (
  db: Database,
  ownerId: OwnerId,
  albumId: string,
  page: PageInput,
) => {
  const album = await findAlbum(db, ownerId, albumId);
  if (!album) return null;
  const [row] = await db
    .insert(pages)
    .values({
      albumId: album.id,
      // New pages go last; computed in the same statement as the insert
      position: sql`(select coalesce(max(${pages.position}) + 1, 0) from ${pages} where ${pages.albumId} = ${album.id})`,
      title: page.title,
      description: page.description,
      stickerLabel: page.stickerLabel,
      ...toDateColumns(page.date),
    })
    .returning();
  if (!row) throw new Error("Page was not created");
  await touchAlbum(db, album.id);
  return toPage(row);
};

export const updatePage = async (
  db: Database,
  ownerId: OwnerId,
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
      ...toDateColumns(page.date),
    })
    .where(and(eq(pages.id, pageId), inArray(pages.albumId, ownedAlbumIds(db, ownerId))))
    .returning();
  if (!row) return null;
  await touchAlbum(db, row.albumId);
  return toPage(row);
};

export const deletePage = async (db: Database, ownerId: OwnerId, pageId: string) => {
  if (!isUuid(pageId)) return false;
  const deleted = await db
    .delete(pages)
    .where(and(eq(pages.id, pageId), inArray(pages.albumId, ownedAlbumIds(db, ownerId))))
    .returning();
  const [first] = deleted;
  if (!first) return false;
  await touchAlbum(db, first.albumId);
  return true;
};

export type MoveDirection = "up" | "down";

export type MoveResult =
  | { status: "moved"; position: number; total: number }
  | { status: "at-edge" }
  | { status: "not-found" };

export const movePage = async (
  db: Database,
  ownerId: OwnerId,
  pageId: string,
  direction: MoveDirection,
): Promise<MoveResult> => {
  const page = await findPage(db, ownerId, pageId);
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
