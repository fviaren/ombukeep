import "server-only";
import { and, eq } from "drizzle-orm";
import { isUuid } from "@/server/albums/queries";
import type { Database } from "@/server/db/client";
import { albums } from "@/server/db/schema";
import type { OwnerId } from "@/server/owner";
import { revokeAccessGrants } from "./grants";
import { hashAlbumPassword } from "./password-hash";

// Changing or removing the password signs out every device that used the
// old one (ADR 0001). The password changes first, so the old one can't
// create new access in between.
const replacePasswordHash = async (
  db: Database,
  ownerId: OwnerId,
  albumId: string,
  passwordHash: string | null,
  now: Date,
) => {
  if (!isUuid(albumId)) return false;
  const updated = await db
    .update(albums)
    .set({ passwordHash })
    .where(and(eq(albums.id, albumId), eq(albums.ownerId, ownerId)))
    .returning();
  if (updated.length === 0) return false;
  await revokeAccessGrants(db, ownerId, albumId, now);
  return true;
};

export const setAlbumPassword = async (
  db: Database,
  ownerId: OwnerId,
  albumId: string,
  password: string,
  now = new Date(),
) => replacePasswordHash(db, ownerId, albumId, await hashAlbumPassword(password), now);

export const removeAlbumPassword = (
  db: Database,
  ownerId: OwnerId,
  albumId: string,
  now = new Date(),
) => replacePasswordHash(db, ownerId, albumId, null, now);

// For checking a visitor's guess. Null when the album has no password.
export const findAlbumPasswordHash = async (db: Database, albumId: string) => {
  if (!isUuid(albumId)) return null;
  const [row] = await db
    .select({ passwordHash: albums.passwordHash })
    .from(albums)
    .where(eq(albums.id, albumId));
  return row?.passwordHash ?? null;
};
