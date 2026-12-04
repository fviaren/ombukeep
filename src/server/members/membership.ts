import { and, eq } from "drizzle-orm";
import { isUuid } from "@/server/albums/album-id";
import type { Database } from "@/server/db/client";
import type { AlbumRole } from "@/server/db/schema";
import { albumMembers } from "@/server/db/schema";
import type { UserId } from "@/server/user-id";

// Proof that a person belongs to an album, and with which role (ADR 0010).
// Only the checks below create one, and every query for an album's data
// requires it, so "forgot to check access" is a type error, not a data leak.
declare const membershipBrand: unique symbol;

export type AlbumMembership = {
  readonly albumId: string;
  readonly userId: UserId;
  readonly role: AlbumRole;
  readonly [membershipBrand]: true;
};

// Owners may also manage sharing and members, and delete the album
export type OwnerMembership = AlbumMembership & { readonly role: "owner" };

export const isOwner = (membership: AlbumMembership): membership is OwnerMembership =>
  membership.role === "owner";

export const findMembership = async (
  db: Database,
  userId: UserId,
  albumId: string,
): Promise<AlbumMembership | null> => {
  if (!isUuid(albumId)) return null;
  const [row] = await db
    .select({ role: albumMembers.role })
    .from(albumMembers)
    .where(and(eq(albumMembers.albumId, albumId), eq(albumMembers.userId, userId)));
  return row ? ({ albumId, userId, role: row.role } as AlbumMembership) : null;
};

export const findOwnership = async (db: Database, userId: UserId, albumId: string) => {
  const membership = await findMembership(db, userId, albumId);
  return membership && isOwner(membership) ? membership : null;
};

// For an album this account just created, as its first owner
export const toNewAlbumOwnership = (albumId: string, userId: UserId) =>
  ({ albumId, userId, role: "owner" }) as OwnerMembership;
