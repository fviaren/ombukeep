import { and, asc, desc, eq } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { albums, pages } from "@/server/db/schema";
import type { OwnerId } from "@/server/owner";

export const listAlbums = (db: Database, ownerId: OwnerId) =>
  db.select().from(albums).where(eq(albums.ownerId, ownerId)).orderBy(desc(albums.updatedAt));

export const findAlbum = async (db: Database, ownerId: OwnerId, albumId: string) => {
  const [album] = await db
    .select()
    .from(albums)
    .where(and(eq(albums.id, albumId), eq(albums.ownerId, ownerId)));
  return album ?? null;
};

export const listPages = async (db: Database, ownerId: OwnerId, albumId: string) => {
  const album = await findAlbum(db, ownerId, albumId);
  if (!album) return null;
  return db.select().from(pages).where(eq(pages.albumId, album.id)).orderBy(asc(pages.position));
};

type NewAlbum = { title: string; description?: string };

export const createAlbum = async (db: Database, ownerId: OwnerId, album: NewAlbum) => {
  const [created] = await db
    .insert(albums)
    .values({ ownerId, title: album.title, description: album.description ?? null })
    .returning();
  if (!created) throw new Error("Album was not created");
  return created;
};
