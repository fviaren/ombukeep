import "server-only";
import { and, asc, count, eq, exists, isNull, ne, or, sql } from "drizzle-orm";
import { maxAudiencesPerAlbum } from "@/lib/audience";
import { isUuid } from "@/server/albums/album-id";
import type { Database } from "@/server/db/client";
import type { AudienceKind } from "@/server/db/schema";
import { accessGrants, albumAudiences, pageAudiences, pages } from "@/server/db/schema";
import type { AlbumMembership, OwnerMembership } from "@/server/members/membership";
import { hashAlbumPassword, verifyAlbumPassword } from "./password-hash";

// Who an album is shared with, each with its own password (ADR 0011). Only
// owners change them; members may read the list, to choose who sees a page.

export type Audience = { id: string; kind: AudienceKind; name: string | null };

// "Everyone" first, then the named audiences in alphabetical order
export const listAudiences = async (
  db: Database,
  membership: AlbumMembership,
): Promise<Audience[]> =>
  db
    .select({ id: albumAudiences.id, kind: albumAudiences.kind, name: albumAudiences.name })
    .from(albumAudiences)
    .where(eq(albumAudiences.albumId, membership.albumId))
    .orderBy(
      sql`${albumAudiences.kind} = 'everyone' desc`,
      asc(sql`lower(${albumAudiences.name})`),
    );

export const hasVisitorPassword = async (db: Database, albumId: string) => {
  const [row] = await db
    .select({ total: count() })
    .from(albumAudiences)
    .where(eq(albumAudiences.albumId, albumId));
  return (row?.total ?? 0) > 0;
};

const hashesOf = (db: Database, albumId: string) =>
  db
    .select({ id: albumAudiences.id, passwordHash: albumAudiences.passwordHash })
    .from(albumAudiences)
    .where(eq(albumAudiences.albumId, albumId));

// The audience a visitor's password belongs to. Every audience's password is
// checked, whichever matches, so the answer takes the same time; an album
// without audiences is checked against a placeholder (ADR 0011).
export const findAudienceByPassword = async (db: Database, albumId: string, password: string) => {
  if (!isUuid(albumId)) return null;
  const audiences = await hashesOf(db, albumId);
  if (audiences.length === 0) {
    await verifyAlbumPassword(password, null);
    return null;
  }
  const matches = await Promise.all(
    audiences.map(async (audience) =>
      (await verifyAlbumPassword(password, audience.passwordHash)) ? audience.id : null,
    ),
  );
  return matches.find((id) => id !== null) ?? null;
};

// The password tells audiences apart, so no two in one album may share it
const isPasswordTaken = async (
  db: Database,
  albumId: string,
  password: string,
  exceptAudienceId: string | null,
) => {
  const others = (await hashesOf(db, albumId)).filter(
    (audience) => audience.id !== exceptAudienceId,
  );
  const matches = await Promise.all(
    others.map((audience) => verifyAlbumPassword(password, audience.passwordHash)),
  );
  return matches.some(Boolean);
};

const signOutAudience = (db: Database, audienceId: string, now: Date) =>
  db
    .update(accessGrants)
    .set({ revokedAt: now })
    .where(and(eq(accessGrants.audienceId, audienceId), isNull(accessGrants.revokedAt)));

export type AudienceChange = "done" | "password-taken" | "name-taken" | "limit" | "not-found";

const findOwnAudience = async (db: Database, ownership: OwnerMembership, audienceId: string) => {
  if (!isUuid(audienceId)) return null;
  const [row] = await db
    .select({ id: albumAudiences.id, kind: albumAudiences.kind })
    .from(albumAudiences)
    .where(and(eq(albumAudiences.id, audienceId), eq(albumAudiences.albumId, ownership.albumId)));
  return row ?? null;
};

const isNameTaken = async (
  db: Database,
  albumId: string,
  name: string,
  exceptAudienceId: string | null,
) => {
  const [row] = await db
    .select({ id: albumAudiences.id })
    .from(albumAudiences)
    .where(
      and(
        eq(albumAudiences.albumId, albumId),
        eq(sql`lower(${albumAudiences.name})`, name.toLowerCase()),
        exceptAudienceId ? ne(albumAudiences.id, exceptAudienceId) : undefined,
      ),
    );
  return row !== undefined;
};

const countAudiences = async (db: Database, albumId: string) => {
  const [row] = await db
    .select({ total: count() })
    .from(albumAudiences)
    .where(eq(albumAudiences.albumId, albumId));
  return row?.total ?? 0;
};

// The album password from M5: the "Everyone" audience. Setting it again
// changes it, and signs out the devices that used the old one.
export const setEveryonePassword = async (
  db: Database,
  ownership: OwnerMembership,
  password: string,
  now = new Date(),
): Promise<AudienceChange> => {
  const [existing] = await db
    .select({ id: albumAudiences.id })
    .from(albumAudiences)
    .where(and(eq(albumAudiences.albumId, ownership.albumId), eq(albumAudiences.kind, "everyone")));
  if (await isPasswordTaken(db, ownership.albumId, password, existing?.id ?? null)) {
    return "password-taken";
  }
  if (!existing && (await countAudiences(db, ownership.albumId)) >= maxAudiencesPerAlbum) {
    return "limit";
  }
  const passwordHash = await hashAlbumPassword(password);
  if (existing) {
    // The password changes first, so the old one can't create new access
    await db.update(albumAudiences).set({ passwordHash }).where(eq(albumAudiences.id, existing.id));
    await signOutAudience(db, existing.id, now);
  } else {
    await db
      .insert(albumAudiences)
      .values({ albumId: ownership.albumId, kind: "everyone", passwordHash, createdAt: now });
  }
  return "done";
};

// Only the album's members can open it afterwards, unless it has audiences.
// Its devices are signed out with it (ON DELETE CASCADE).
export const removeEveryonePassword = async (db: Database, ownership: OwnerMembership) => {
  await db
    .delete(albumAudiences)
    .where(and(eq(albumAudiences.albumId, ownership.albumId), eq(albumAudiences.kind, "everyone")));
};

export const createAudience = async (
  db: Database,
  ownership: OwnerMembership,
  input: { name: string; password: string },
  now = new Date(),
): Promise<AudienceChange> => {
  if ((await countAudiences(db, ownership.albumId)) >= maxAudiencesPerAlbum) return "limit";
  if (await isNameTaken(db, ownership.albumId, input.name, null)) return "name-taken";
  if (await isPasswordTaken(db, ownership.albumId, input.password, null)) return "password-taken";
  await db.insert(albumAudiences).values({
    albumId: ownership.albumId,
    kind: "named",
    name: input.name,
    passwordHash: await hashAlbumPassword(input.password),
    createdAt: now,
  });
  return "done";
};

export const renameAudience = async (
  db: Database,
  ownership: OwnerMembership,
  audienceId: string,
  name: string,
): Promise<AudienceChange> => {
  const audience = await findOwnAudience(db, ownership, audienceId);
  if (!audience || audience.kind !== "named") return "not-found";
  if (await isNameTaken(db, ownership.albumId, name, audience.id)) return "name-taken";
  await db.update(albumAudiences).set({ name }).where(eq(albumAudiences.id, audience.id));
  return "done";
};

// Signs out the devices that used the old password, of this audience only
export const changeAudiencePassword = async (
  db: Database,
  ownership: OwnerMembership,
  audienceId: string,
  password: string,
  now = new Date(),
): Promise<AudienceChange> => {
  const audience = await findOwnAudience(db, ownership, audienceId);
  if (!audience) return "not-found";
  if (await isPasswordTaken(db, ownership.albumId, password, audience.id)) {
    return "password-taken";
  }
  await db
    .update(albumAudiences)
    .set({ passwordHash: await hashAlbumPassword(password) })
    .where(eq(albumAudiences.id, audience.id));
  await signOutAudience(db, audience.id, now);
  return "done";
};

// Its devices are signed out with it (ON DELETE CASCADE). Pages that were
// only for this audience stay hidden from visitors (ADR 0011).
export const deleteAudience = async (
  db: Database,
  ownership: OwnerMembership,
  audienceId: string,
): Promise<AudienceChange> => {
  const audience = await findOwnAudience(db, ownership, audienceId);
  if (!audience) return "not-found";
  await db.delete(albumAudiences).where(eq(albumAudiences.id, audience.id));
  return "done";
};

// Whether an audience may see a page: it's for everyone, or for this audience
export const isPageVisibleTo = async (db: Database, pageId: string, audienceId: string) => {
  const [row] = await db
    .select({ id: pages.id })
    .from(pages)
    .where(
      and(
        eq(pages.id, pageId),
        or(
          eq(pages.visibility, "everyone"),
          exists(
            db
              .select({ pageId: pageAudiences.pageId })
              .from(pageAudiences)
              .where(
                and(eq(pageAudiences.pageId, pages.id), eq(pageAudiences.audienceId, audienceId)),
              ),
          ),
        ),
      ),
    );
  return row !== undefined;
};

// The named audiences a page can be limited to, for the page form. "Everyone"
// isn't one of them: it only sees pages for everyone.
export const listNamedAudiences = async (db: Database, membership: AlbumMembership) =>
  (await listAudiences(db, membership)).flatMap((audience) =>
    audience.kind === "named" && audience.name ? [{ id: audience.id, name: audience.name }] : [],
  );
