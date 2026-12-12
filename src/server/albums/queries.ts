import { count, desc, eq, getTableColumns, inArray } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { albumMembers, albums, pages, mediaItems } from "@/server/db/schema";
import type { AlbumMembership, OwnerMembership } from "@/server/members/membership";
import { toNewAlbumOwnership } from "@/server/members/membership";
import type { UserId } from "@/server/user-id";

export { isUuid } from "./album-id";

export type AlbumInput = { title: string; description: string | null };

// Every album the person belongs to, with their role in it
export const listAlbums = (db: Database, userId: UserId) =>
  db
    .select({ ...getTableColumns(albums), role: albumMembers.role, pageCount: count(pages.id) })
    .from(albumMembers)
    .innerJoin(albums, eq(albums.id, albumMembers.albumId))
    .leftJoin(pages, eq(pages.albumId, albums.id))
    .where(eq(albumMembers.userId, userId))
    .groupBy(albums.id, albumMembers.role)
    .orderBy(desc(albums.updatedAt));

export const findAlbum = async (db: Database, membership: AlbumMembership) => {
  const [album] = await db.select().from(albums).where(eq(albums.id, membership.albumId));
  return album ?? null;
};

// The album and its first owner are two writes (Neon's HTTP driver has no
// transactions, ADR 0008), so an album left without an owner is removed again
export const createAlbum = async (db: Database, userId: UserId, album: AlbumInput) => {
  const [created] = await db
    .insert(albums)
    .values({ createdBy: userId, title: album.title, description: album.description })
    .returning();
  if (!created) throw new Error("Album was not created");
  try {
    await db.insert(albumMembers).values({ albumId: created.id, userId, role: "owner" });
  } catch (error) {
    await db.delete(albums).where(eq(albums.id, created.id));
    throw error;
  }
  return { album: created, ownership: toNewAlbumOwnership(created.id, userId) };
};

export const updateAlbum = async (db: Database, membership: AlbumMembership, album: AlbumInput) => {
  const [updated] = await db
    .update(albums)
    .set({ title: album.title, description: album.description })
    .where(eq(albums.id, membership.albumId))
    .returning();
  return updated ?? null;
};

// Pages, members and everything else go with the album (ON DELETE CASCADE).
// The photos' rows are deleted first, so their storage keys can be returned
// and the caller removes their files right away (ADR 0005).
export const deleteAlbum = async (db: Database, ownership: OwnerMembership) => {
  const deletedPhotos = await db
    .delete(mediaItems)
    .where(
      inArray(
        mediaItems.pageId,
        db.select({ id: pages.id }).from(pages).where(eq(pages.albumId, ownership.albumId)),
      ),
    )
    .returning();
  const deleted = await db.delete(albums).where(eq(albums.id, ownership.albumId)).returning();
  if (deleted.length === 0) return null;
  return { storageKeys: deletedPhotos.map((photo) => photo.storageKey) };
};

// Keeps "Your albums" sorted by recent activity when pages change
export const touchAlbum = (db: Database, albumId: string) =>
  db.update(albums).set({ updatedAt: new Date() }).where(eq(albums.id, albumId));
