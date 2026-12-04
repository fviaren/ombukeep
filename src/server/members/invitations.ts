import "server-only";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { demo } from "@/content/demo";
import { isUuid } from "@/server/albums/album-id";
import type { Database } from "@/server/db/client";
import type { AlbumRole } from "@/server/db/schema";
import { albumInvitations, albumMembers, albums, invitationSends, users } from "@/server/db/schema";
import { createSecretToken, hashSecretToken } from "@/server/secret-token";
import type { UserId } from "@/server/user-id";
import type { AlbumMembership, OwnerMembership } from "./membership";
import { findMembership } from "./membership";

const hour = 60 * 60 * 1000;

// ADR 0010: a link works for a week, and an account sends at most 20 a day
export const invitationLifetimeMs = 7 * 24 * hour;
export const invitationLimit = { maxPerWindow: 20, windowMs: 24 * hour } as const;

export type InvitationInput = { email: string; role: AlbumRole };

export type InviteResult =
  | { status: "invited"; token: string; email: string; role: AlbumRole; expiresAt: Date }
  | { status: "already-member" }
  | { status: "demo" }
  | { status: "limit" };

const normalizeEmail = (email: string) => email.trim().toLowerCase();

const isPending = (now: Date) =>
  and(
    isNull(albumInvitations.acceptedAt),
    isNull(albumInvitations.revokedAt),
    gt(albumInvitations.expiresAt, now),
  );

const findEmail = async (db: Database, userId: UserId) => {
  const [row] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId));
  return row?.email ?? null;
};

const isMemberByEmail = async (db: Database, albumId: string, email: string) => {
  const [row] = await db
    .select({ userId: albumMembers.userId })
    .from(albumMembers)
    .innerJoin(users, eq(users.id, albumMembers.userId))
    .where(and(eq(albumMembers.albumId, albumId), eq(sql`lower(${users.email})`, email)));
  return row !== undefined;
};

// Counts one more invitation, unless the account already sent its share in
// the current window. Checking and counting is one statement, so two
// invitations sent at once can't both slip past the limit.
const countInvitation = async (db: Database, userId: UserId, now: Date) => {
  const windowStart = new Date(now.getTime() - invitationLimit.windowMs);
  const hasEnded = sql`${invitationSends.windowStartedAt} <= ${windowStart.toISOString()}::timestamptz`;
  const counted = await db
    .insert(invitationSends)
    .values({ userId, windowStartedAt: now, sent: 1 })
    .onConflictDoUpdate({
      target: invitationSends.userId,
      set: {
        sent: sql`case when ${hasEnded} then 1 else ${invitationSends.sent} + 1 end`,
        windowStartedAt: sql`case when ${hasEnded} then ${now.toISOString()}::timestamptz else ${invitationSends.windowStartedAt} end`,
      },
      setWhere: sql`${hasEnded} or ${invitationSends.sent} < ${invitationLimit.maxPerWindow}`,
    })
    .returning();
  return counted.length > 0;
};

export const inviteMember = async (
  db: Database,
  ownership: OwnerMembership,
  input: InvitationInput,
  now = new Date(),
): Promise<InviteResult> => {
  // The demo's login is public, so it must not send email to anyone
  if ((await findEmail(db, ownership.userId)) === demo.email) return { status: "demo" };

  const email = normalizeEmail(input.email);
  if (await isMemberByEmail(db, ownership.albumId, email)) return { status: "already-member" };
  if (!(await countInvitation(db, ownership.userId, now))) return { status: "limit" };

  // Inviting the same address again replaces the earlier link
  await db
    .update(albumInvitations)
    .set({ revokedAt: now })
    .where(
      and(
        eq(albumInvitations.albumId, ownership.albumId),
        eq(albumInvitations.email, email),
        isPending(now),
      ),
    );

  const { token, tokenHash } = createSecretToken();
  const expiresAt = new Date(now.getTime() + invitationLifetimeMs);
  await db.insert(albumInvitations).values({
    albumId: ownership.albumId,
    email,
    role: input.role,
    tokenHash,
    invitedBy: ownership.userId,
    createdAt: now,
    expiresAt,
  });
  return { status: "invited", token, email, role: input.role, expiresAt };
};

export type PendingInvitation = {
  id: string;
  email: string;
  role: AlbumRole;
  expiresAt: Date;
};

export const listPendingInvitations = async (
  db: Database,
  ownership: OwnerMembership,
  now = new Date(),
): Promise<PendingInvitation[]> =>
  db
    .select({
      id: albumInvitations.id,
      email: albumInvitations.email,
      role: albumInvitations.role,
      expiresAt: albumInvitations.expiresAt,
    })
    .from(albumInvitations)
    .where(and(eq(albumInvitations.albumId, ownership.albumId), isPending(now)))
    .orderBy(desc(albumInvitations.createdAt));

export const cancelInvitation = async (
  db: Database,
  ownership: OwnerMembership,
  invitationId: string,
  now = new Date(),
) => {
  if (!isUuid(invitationId)) return false;
  const cancelled = await db
    .update(albumInvitations)
    .set({ revokedAt: now })
    .where(
      and(
        eq(albumInvitations.id, invitationId),
        eq(albumInvitations.albumId, ownership.albumId),
        isPending(now),
      ),
    )
    .returning();
  return cancelled.length > 0;
};

export type OpenInvitation = {
  albumTitle: string;
  inviterName: string;
  email: string;
  role: AlbumRole;
  expiresAt: Date;
};

// What someone opening an invitation link may learn. Details of the album are
// only for the invited address: anyone else learns no more than that the
// link is for another address (ADR 0010).
export type InvitationLookup =
  | { status: "open"; invitation: OpenInvitation }
  | { status: "other-email"; maskedEmail: string }
  | { status: "member"; albumId: string }
  | { status: "ended" };

// "jane.doe@example.com" becomes "j•••@example.com": enough to recognise
// which of your addresses it is, without showing a stranger the address
export const maskEmail = (email: string) => {
  const [local = "", domain = ""] = email.split("@");
  return `${local.slice(0, 1)}•••@${domain}`;
};

const findByToken = async (db: Database, token: string) => {
  const [row] = await db
    .select({
      albumId: albumInvitations.albumId,
      albumTitle: albums.title,
      inviterName: users.name,
      email: albumInvitations.email,
      role: albumInvitations.role,
      expiresAt: albumInvitations.expiresAt,
      acceptedAt: albumInvitations.acceptedAt,
      revokedAt: albumInvitations.revokedAt,
    })
    .from(albumInvitations)
    .innerJoin(albums, eq(albums.id, albumInvitations.albumId))
    .innerJoin(users, eq(users.id, albumInvitations.invitedBy))
    .where(eq(albumInvitations.tokenHash, hashSecretToken(token)));
  return row ?? null;
};

export type Invitee = { userId: UserId; email: string };

export const lookUpInvitation = async (
  db: Database,
  token: string,
  invitee: Invitee,
  now = new Date(),
): Promise<InvitationLookup> => {
  const row = await findByToken(db, token);
  // Unknown, used, cancelled and expired links all look the same
  if (!row || row.acceptedAt || row.revokedAt || row.expiresAt <= now) {
    // Except for someone who joined with it, so the link still leads them in
    if (row && (await findMembership(db, invitee.userId, row.albumId))) {
      return { status: "member", albumId: row.albumId };
    }
    return { status: "ended" };
  }
  if (row.email !== normalizeEmail(invitee.email)) {
    return { status: "other-email", maskedEmail: maskEmail(row.email) };
  }
  return {
    status: "open",
    invitation: {
      albumTitle: row.albumTitle,
      inviterName: row.inviterName,
      email: row.email,
      role: row.role,
      expiresAt: row.expiresAt,
    },
  };
};

export type AcceptResult =
  { status: "joined"; membership: AlbumMembership } | Exclude<InvitationLookup, { status: "open" }>;

// Joining happens only on an explicit click, never on opening the link
// (ADR 0010). Using the invitation and checking it's still open is one
// statement, so a link can't be used twice.
export const acceptInvitation = async (
  db: Database,
  token: string,
  invitee: Invitee,
  now = new Date(),
): Promise<AcceptResult> => {
  const [used] = await db
    .update(albumInvitations)
    .set({ acceptedAt: now })
    .where(
      and(
        eq(albumInvitations.tokenHash, hashSecretToken(token)),
        eq(albumInvitations.email, normalizeEmail(invitee.email)),
        isPending(now),
      ),
    )
    .returning();
  if (!used) {
    const lookup = await lookUpInvitation(db, token, invitee, now);
    return lookup.status === "open" ? { status: "ended" } : lookup;
  }
  // Someone who already belongs keeps the role they have
  await db
    .insert(albumMembers)
    .values({ albumId: used.albumId, userId: invitee.userId, role: used.role })
    .onConflictDoNothing();
  const membership = await findMembership(db, invitee.userId, used.albumId);
  return membership ? { status: "joined", membership } : { status: "ended" };
};
