import "server-only";
import { eq } from "drizzle-orm";
import { isUuid } from "@/server/albums/queries";
import type { Database } from "@/server/db/client";
import { albums } from "@/server/db/schema";
import type { OwnerMembership } from "@/server/members/membership";
import { revokeAccessGrants } from "./grants";
import { hashAlbumPassword } from "./password-hash";

// Changing or removing the password signs out every device that used the
// old one (ADR 0001). The password changes first, so the old one can't
// create new access in between.
const replacePasswordHash = async (
  db: Database,
  ownership: OwnerMembership,
  passwordHash: string | null,
  now: Date,
) => {
  const updated = await db
    .update(albums)
    .set({ passwordHash })
    .where(eq(albums.id, ownership.albumId))
    .returning();
  if (updated.length === 0) return false;
  await revokeAccessGrants(db, ownership, now);
  return true;
};

export const setAlbumPassword = async (
  db: Database,
  ownership: OwnerMembership,
  password: string,
  now = new Date(),
) => replacePasswordHash(db, ownership, await hashAlbumPassword(password), now);

export const removeAlbumPassword = (db: Database, ownership: OwnerMembership, now = new Date()) =>
  replacePasswordHash(db, ownership, null, now);

// For checking a visitor's guess. Null when the album has no password.
export const findAlbumPasswordHash = async (db: Database, albumId: string) => {
  if (!isUuid(albumId)) return null;
  const [row] = await db
    .select({ passwordHash: albums.passwordHash })
    .from(albums)
    .where(eq(albums.id, albumId));
  return row?.passwordHash ?? null;
};
