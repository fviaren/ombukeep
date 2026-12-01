import { and, count, desc, eq, getTableColumns } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/server/db/client";
import { albums, pages } from "@/server/db/schema";
import type { OwnerId } from "@/server/owner";

// IDs arrive from URLs and forms. Anything that isn't a UUID can't be an
// album or page, and would make Postgres throw instead of finding nothing.
export const isUuid = (value: string) => z.uuid().safeParse(value).success;

export type AlbumInput = { title: string; description: string | null };

export const listAlbums = (db: Database, ownerId: OwnerId) =>
  db
    .select({ ...getTableColumns(albums), pageCount: count(pages.id) })
    .from(albums)
    .leftJoin(pages, eq(pages.albumId, albums.id))
    .where(eq(albums.ownerId, ownerId))
    .groupBy(albums.id)
    .orderBy(desc(albums.updatedAt));

export const findAlbum = async (db: Database, ownerId: OwnerId, albumId: string) => {
  if (!isUuid(albumId)) return null;
  const [album] = await db
    .select()
    .from(albums)
    .where(and(eq(albums.id, albumId), eq(albums.ownerId, ownerId)));
  return album ?? null;
};

export const createAlbum = async (db: Database, ownerId: OwnerId, album: AlbumInput) => {
  const [created] = await db
    .insert(albums)
    .values({ ownerId, title: album.title, description: album.description })
    .returning();
  if (!created) throw new Error("Album was not created");
  return created;
};

export const updateAlbum = async (
  db: Database,
  ownerId: OwnerId,
  albumId: string,
  album: AlbumInput,
) => {
  if (!isUuid(albumId)) return null;
  const [updated] = await db
    .update(albums)
    .set({ title: album.title, description: album.description })
    .where(and(eq(albums.id, albumId), eq(albums.ownerId, ownerId)))
    .returning();
  return updated ?? null;
};

// Pages go with their album (ON DELETE CASCADE)
export const deleteAlbum = async (db: Database, ownerId: OwnerId, albumId: string) => {
  if (!isUuid(albumId)) return false;
  const deleted = await db
    .delete(albums)
    .where(and(eq(albums.id, albumId), eq(albums.ownerId, ownerId)))
    .returning();
  return deleted.length > 0;
};

// Keeps "Your albums" sorted by recent activity when pages change
export const touchAlbum = (db: Database, albumId: string) =>
  db.update(albums).set({ updatedAt: new Date() }).where(eq(albums.id, albumId));
