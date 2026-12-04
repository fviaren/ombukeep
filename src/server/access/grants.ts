import "server-only";
import { and, asc, count, eq, gt, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { isUuid } from "@/server/albums/album-id";
import type { Database } from "@/server/db/client";
import { accessGrants, albumAudiences } from "@/server/db/schema";
import type { OwnerMembership } from "@/server/members/membership";
import { findMembership } from "@/server/members/membership";
import { createSecretToken, hashSecretToken } from "@/server/secret-token";
import type { UserId } from "@/server/user-id";
import { toAlbumAccess } from "./album-access";

// About a year, so a visitor enters the password once per device (ADR 0001)
export const grantLifetimeMs = 365 * 24 * 60 * 60 * 1000;

// The token goes to the device; only its hash is stored. Each grant belongs
// to the audience whose password was entered (ADR 0011).
export const createAccessGrant = async (
  db: Database,
  audience: { albumId: string; audienceId: string },
  now = new Date(),
) => {
  const { token, tokenHash } = createSecretToken();
  const expiresAt = new Date(now.getTime() + grantLifetimeMs);
  await db.insert(accessGrants).values({
    albumId: audience.albumId,
    audienceId: audience.audienceId,
    kind: "password",
    tokenHash,
    createdAt: now,
    expiresAt,
  });
  return { token, expiresAt };
};

const isActive = (now: Date) =>
  and(isNull(accessGrants.revokedAt), gt(accessGrants.expiresAt, now));

// What a device's tokens open: the pages of every audience they belong to.
// Tokens that no longer work are left out, so the cookie can drop them.
export const findAccessByTokens = async (
  db: Database,
  albumId: string,
  tokens: readonly string[],
  now = new Date(),
) => {
  if (!isUuid(albumId) || tokens.length === 0) return { access: null, validTokens: [] };
  const hashes = tokens.map((token) => ({ token, hash: hashSecretToken(token) }));
  const grants = await db
    .select({ tokenHash: accessGrants.tokenHash, audienceId: accessGrants.audienceId })
    .from(accessGrants)
    .where(
      and(
        eq(accessGrants.albumId, albumId),
        inArray(
          accessGrants.tokenHash,
          hashes.map((entry) => entry.hash),
        ),
        isActive(now),
      ),
    );
  const validTokens = hashes
    .filter((entry) => grants.some((grant) => grant.tokenHash === entry.hash))
    .map((entry) => entry.token);
  const audienceIds = [...new Set(grants.map((grant) => grant.audienceId))];
  return {
    access:
      audienceIds.length > 0
        ? toAlbumAccess(albumId, "grant", { kind: "audiences", audienceIds })
        : null,
    validTokens,
  };
};

// What a member previewing the album sees (ADR 0011): as one of its
// audiences, by default "Everyone", or the first named audience. An album
// without audiences shows every page, as visitors will see it once a password
// is set.
export const findAccessAsMember = async (
  db: Database,
  userId: UserId,
  albumId: string,
  previewAudienceId: string | null = null,
) => {
  if (!(await findMembership(db, userId, albumId))) return null;
  const audiences = await db
    .select({ id: albumAudiences.id, kind: albumAudiences.kind })
    .from(albumAudiences)
    .where(eq(albumAudiences.albumId, albumId))
    .orderBy(
      sql`${albumAudiences.kind} = 'everyone' desc`,
      asc(sql`lower(${albumAudiences.name})`),
    );
  const chosen =
    audiences.find((audience) => audience.id === previewAudienceId) ?? audiences[0] ?? null;
  return toAlbumAccess(
    albumId,
    "member",
    chosen ? { kind: "audiences", audienceIds: [chosen.id] } : { kind: "all" },
  );
};

export const countActiveGrants = async (
  db: Database,
  ownership: OwnerMembership,
  now = new Date(),
) => {
  const [row] = await db
    .select({ total: count() })
    .from(accessGrants)
    .where(and(eq(accessGrants.albumId, ownership.albumId), isActive(now)));
  return row?.total ?? 0;
};

// How many devices each audience has signed in, by audience ID
export const countActiveGrantsByAudience = async (
  db: Database,
  ownership: OwnerMembership,
  now = new Date(),
) => {
  const rows = await db
    .select({ audienceId: accessGrants.audienceId, total: count() })
    .from(accessGrants)
    .where(and(eq(accessGrants.albumId, ownership.albumId), isActive(now)))
    .groupBy(accessGrants.audienceId);
  return new Map(rows.map((row) => [row.audienceId, row.total]));
};

// Signs out every device that opened the album, whatever its audience
export const revokeAccessGrants = async (
  db: Database,
  ownership: OwnerMembership,
  now = new Date(),
) => {
  await db
    .update(accessGrants)
    .set({ revokedAt: now })
    .where(and(eq(accessGrants.albumId, ownership.albumId), isNull(accessGrants.revokedAt)));
};

// A visitor locking the album again on their own device
export const deleteAccessGrants = async (
  db: Database,
  albumId: string,
  tokens: readonly string[],
) => {
  if (tokens.length === 0) return;
  await db
    .delete(accessGrants)
    .where(
      and(
        eq(accessGrants.albumId, albumId),
        inArray(accessGrants.tokenHash, tokens.map(hashSecretToken)),
      ),
    );
};

// Grants that can never be used again are removed whenever someone unlocks
// the album, so no scheduled cleanup job is needed
export const removeUnusableGrants = (db: Database, albumId: string, now = new Date()) =>
  db
    .delete(accessGrants)
    .where(
      and(
        eq(accessGrants.albumId, albumId),
        or(lt(accessGrants.expiresAt, now), isNotNull(accessGrants.revokedAt)),
      ),
    );
