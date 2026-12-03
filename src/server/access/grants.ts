import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, count, eq, gt, isNotNull, isNull, lt, or } from "drizzle-orm";
import { findAlbum, isUuid } from "@/server/albums/queries";
import type { Database } from "@/server/db/client";
import { accessGrants } from "@/server/db/schema";
import type { OwnerId } from "@/server/owner";
import { toAlbumAccess } from "./album-access";

// About a year, so a visitor enters the password once per device (ADR 0001)
export const grantLifetimeMs = 365 * 24 * 60 * 60 * 1000;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

// The token goes to the device; only its hash is stored
export const createAccessGrant = async (db: Database, albumId: string, now = new Date()) => {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + grantLifetimeMs);
  await db
    .insert(accessGrants)
    .values({ albumId, kind: "password", tokenHash: hashToken(token), createdAt: now, expiresAt });
  return { token, expiresAt };
};

const isActive = (now: Date) =>
  and(isNull(accessGrants.revokedAt), gt(accessGrants.expiresAt, now));

export const findAccessByToken = async (
  db: Database,
  albumId: string,
  token: string,
  now = new Date(),
) => {
  if (!isUuid(albumId)) return null;
  const [grant] = await db
    .select({ id: accessGrants.id })
    .from(accessGrants)
    .where(
      and(
        eq(accessGrants.albumId, albumId),
        eq(accessGrants.tokenHash, hashToken(token)),
        isActive(now),
      ),
    );
  return grant ? toAlbumAccess(albumId, "grant") : null;
};

// For the owner's own preview of what visitors see
export const findAccessAsOwner = async (db: Database, ownerId: OwnerId, albumId: string) =>
  (await findAlbum(db, ownerId, albumId)) ? toAlbumAccess(albumId, "owner") : null;

export const countActiveGrants = async (
  db: Database,
  ownerId: OwnerId,
  albumId: string,
  now = new Date(),
) => {
  if (!(await findAlbum(db, ownerId, albumId))) return 0;
  const [row] = await db
    .select({ total: count() })
    .from(accessGrants)
    .where(and(eq(accessGrants.albumId, albumId), isActive(now)));
  return row?.total ?? 0;
};

// Signs out every device that opened the album with its password
export const revokeAccessGrants = async (
  db: Database,
  ownerId: OwnerId,
  albumId: string,
  now = new Date(),
) => {
  if (!(await findAlbum(db, ownerId, albumId))) return false;
  await db
    .update(accessGrants)
    .set({ revokedAt: now })
    .where(and(eq(accessGrants.albumId, albumId), isNull(accessGrants.revokedAt)));
  return true;
};

// A visitor locking the album again on their own device
export const deleteAccessGrant = (db: Database, albumId: string, token: string) =>
  db
    .delete(accessGrants)
    .where(and(eq(accessGrants.albumId, albumId), eq(accessGrants.tokenHash, hashToken(token))));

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
