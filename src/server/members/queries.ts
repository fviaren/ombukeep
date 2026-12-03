import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import type { AlbumRole } from "@/server/db/schema";
import { albumMembers, users } from "@/server/db/schema";
import type { UserId } from "@/server/user-id";
import type { AlbumMembership, OwnerMembership } from "./membership";

export type Member = {
  userId: UserId;
  name: string;
  email: string;
  role: AlbumRole;
  joinedAt: Date;
};

// Owners first, then everyone else in the order they joined
export const listMembers = async (db: Database, membership: AlbumMembership) => {
  const rows = await db
    .select({
      userId: albumMembers.userId,
      name: users.name,
      email: users.email,
      role: albumMembers.role,
      joinedAt: albumMembers.createdAt,
    })
    .from(albumMembers)
    .innerJoin(users, eq(users.id, albumMembers.userId))
    .where(eq(albumMembers.albumId, membership.albumId))
    .orderBy(sql`${albumMembers.role} = 'owner' desc`, asc(albumMembers.createdAt));
  return rows.map((row): Member => ({ ...row, userId: row.userId as UserId }));
};

export type MemberChange = "done" | "last-owner" | "not-found";

// An album always keeps an owner (ADR 0010). The check is part of the same
// statement as the change, so it holds without a transaction. Two owners
// demoting each other at the very same moment could still both succeed; that
// is rare enough that it's accepted rather than adding locks.
const leavesAnotherOwner = sql`exists (
  select 1 from ${albumMembers} as other
  where other.album_id = ${albumMembers.albumId}
    and other.role = 'owner'
    and other.user_id <> ${albumMembers.userId}
)`;

const member = (albumId: string, userId: string) =>
  and(eq(albumMembers.albumId, albumId), eq(albumMembers.userId, userId));

const explainNoChange = async (db: Database, albumId: string, userId: string) => {
  const [row] = await db.select().from(albumMembers).where(member(albumId, userId));
  return row ? "last-owner" : "not-found";
};

export const changeMemberRole = async (
  db: Database,
  ownership: OwnerMembership,
  userId: string,
  role: AlbumRole,
): Promise<MemberChange> => {
  const changed = await db
    .update(albumMembers)
    .set({ role })
    .where(
      and(
        member(ownership.albumId, userId),
        role === "owner"
          ? undefined
          : sql`(${albumMembers.role} <> 'owner' or ${leavesAnotherOwner})`,
      ),
    )
    .returning();
  return changed.length > 0 ? "done" : explainNoChange(db, ownership.albumId, userId);
};

const removeFromAlbum = async (
  db: Database,
  albumId: string,
  userId: string,
): Promise<MemberChange> => {
  const removed = await db
    .delete(albumMembers)
    .where(
      and(member(albumId, userId), sql`(${albumMembers.role} <> 'owner' or ${leavesAnotherOwner})`),
    )
    .returning();
  return removed.length > 0 ? "done" : explainNoChange(db, albumId, userId);
};

export const removeMember = (db: Database, ownership: OwnerMembership, userId: string) =>
  removeFromAlbum(db, ownership.albumId, userId);

// Any member may leave, except the last owner
export const leaveAlbum = (db: Database, membership: AlbumMembership) =>
  removeFromAlbum(db, membership.albumId, membership.userId);
