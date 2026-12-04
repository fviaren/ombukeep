import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { like } from "drizzle-orm";
import { createAlbum, deleteAlbum } from "@/server/albums/queries";
import { accessGrants, albums, passwordGuesses, users } from "@/server/db/schema";
import type { OwnerMembership } from "@/server/members/membership";
import type { UserId } from "@/server/user-id";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import { addTestMember, createTestDatabase, createTestUser } from "@/test/test-database";
import { findAlbumPasswordHash, removeAlbumPassword, setAlbumPassword } from "./album-password";
import {
  countActiveGrants,
  createAccessGrant,
  deleteAccessGrant,
  findAccessAsMember,
  findAccessByToken,
  grantLifetimeMs,
  removeUnusableGrants,
  revokeAccessGrants,
} from "./grants";
import {
  guessLimits,
  isGuessingBlocked,
  recordWrongGuess,
  removeEndedGuessWindows,
} from "./guess-limits";
import { verifyAlbumPassword } from "./password-hash";

const minutes = (count: number) => count * 60 * 1000;

describe("access to albums", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  let alice: UserId;
  let bob: UserId;
  let album: OwnerMembership;
  let otherAlbum: OwnerMembership;
  let albumId: string;
  let otherAlbumId: string;

  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  beforeEach(async () => {
    // Deleting an account keeps albums with no owner left until account
    // deletion is built (ADR 0010), so albums are cleared too
    await db.delete(albums);
    await db.delete(users);
    alice = toUserIdFromVerifiedSession(await createTestUser(db, "alice"));
    bob = toUserIdFromVerifiedSession(await createTestUser(db, "bob"));
    album = (await createAlbum(db, alice, { title: "Biscuit", description: null })).ownership;
    otherAlbum = (await createAlbum(db, alice, { title: "Trip", description: null })).ownership;
    albumId = album.albumId;
    otherAlbumId = otherAlbum.albumId;
  });

  describe("album passwords", () => {
    it("are set and removed for one album only", async () => {
      expect(await findAlbumPasswordHash(db, albumId)).toBeNull();
      expect(await setAlbumPassword(db, album, "biscuit loves the beach")).toBe(true);
      const hash = await findAlbumPasswordHash(db, albumId);
      expect(await verifyAlbumPassword("biscuit loves the beach", hash)).toBe(true);
      expect(await findAlbumPasswordHash(db, otherAlbumId)).toBeNull();

      expect(await removeAlbumPassword(db, album)).toBe(true);
      expect(await findAlbumPasswordHash(db, albumId)).toBeNull();
    });

    it("sign out every device when changed or removed", async () => {
      await setAlbumPassword(db, album, "first password");
      const before = await createAccessGrant(db, albumId);
      await setAlbumPassword(db, album, "second password");
      expect(await findAccessByToken(db, albumId, before.token)).toBeNull();

      const after = await createAccessGrant(db, albumId);
      expect(await findAccessByToken(db, albumId, after.token)).not.toBeNull();
      await removeAlbumPassword(db, album);
      expect(await findAccessByToken(db, albumId, after.token)).toBeNull();
    });

    it("are never stored as typed", async () => {
      await setAlbumPassword(db, album, "biscuit loves the beach");
      const [row] = await db.select().from(albums);
      expect(JSON.stringify(row)).not.toContain("biscuit loves");
    });
  });

  describe("access grants", () => {
    it("open only their own album, with the right token", async () => {
      const { token } = await createAccessGrant(db, albumId);
      expect(await findAccessByToken(db, albumId, token)).toEqual({ albumId, via: "grant" });
      expect(await findAccessByToken(db, otherAlbumId, token)).toBeNull();
      expect(await findAccessByToken(db, albumId, `${token}x`)).toBeNull();
      expect(await findAccessByToken(db, "not-a-uuid", token)).toBeNull();
    });

    it("store only a hash of the token", async () => {
      const { token } = await createAccessGrant(db, albumId);
      const [row] = await db.select().from(accessGrants);
      expect(row?.tokenHash).not.toContain(token);
      expect(row?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    });

    it("last about a year", async () => {
      const now = new Date("2026-12-02T12:00:00Z");
      const { token, expiresAt } = await createAccessGrant(db, albumId, now);
      expect(expiresAt.getTime() - now.getTime()).toBe(grantLifetimeMs);
      const almost = new Date(expiresAt.getTime() - 1000);
      expect(await findAccessByToken(db, albumId, token, almost)).not.toBeNull();
      expect(await findAccessByToken(db, albumId, token, expiresAt)).toBeNull();
    });

    it("are all revoked at once, for one album only", async () => {
      const { token } = await createAccessGrant(db, albumId);
      const other = await createAccessGrant(db, otherAlbumId);
      expect(await countActiveGrants(db, album)).toBe(1);

      await revokeAccessGrants(db, album);
      expect(await findAccessByToken(db, albumId, token)).toBeNull();
      expect(await countActiveGrants(db, album)).toBe(0);
      expect(await findAccessByToken(db, otherAlbumId, other.token)).not.toBeNull();
    });

    it("can be given up by the device that holds it", async () => {
      const mine = await createAccessGrant(db, albumId);
      const theirs = await createAccessGrant(db, albumId);
      await deleteAccessGrant(db, albumId, mine.token);
      expect(await findAccessByToken(db, albumId, mine.token)).toBeNull();
      expect(await findAccessByToken(db, albumId, theirs.token)).not.toBeNull();
    });

    it("are removed once expired or revoked", async () => {
      const now = new Date();
      await createAccessGrant(db, albumId, new Date(now.getTime() - grantLifetimeMs - 1000));
      const current = await createAccessGrant(db, albumId, now);
      await createAccessGrant(db, otherAlbumId);
      await revokeAccessGrants(db, otherAlbum);

      await removeUnusableGrants(db, albumId, now);
      await removeUnusableGrants(db, otherAlbumId, now);
      expect(await db.select().from(accessGrants)).toHaveLength(1);
      expect(await findAccessByToken(db, albumId, current.token)).not.toBeNull();
    });

    it("go with their album", async () => {
      await createAccessGrant(db, albumId);
      await deleteAlbum(db, album);
      expect(await db.select().from(accessGrants)).toEqual([]);
    });

    it("are never needed by members, and never given to anyone else", async () => {
      expect(await findAccessAsMember(db, alice, albumId)).toEqual({ albumId, via: "member" });
      expect(await findAccessAsMember(db, bob, albumId)).toBeNull();

      await addTestMember(db, albumId, bob, "editor");
      expect(await findAccessAsMember(db, bob, albumId)).toEqual({ albumId, via: "member" });
      expect(await findAccessAsMember(db, bob, otherAlbumId)).toBeNull();
    });
  });

  describe("password guesses", () => {
    const address = "10.0.0.1";
    const limit = guessLimits.address.maxWrongGuesses;

    const guessWrong = async (times: number, from: string, now: Date) => {
      for (let guess = 0; guess < times; guess++) {
        await recordWrongGuess(db, albumId, from, now);
      }
    };

    it("are blocked from one address after too many wrong ones", async () => {
      const now = new Date();
      await guessWrong(limit - 1, address, now);
      expect(await isGuessingBlocked(db, albumId, address, now)).toBe(false);
      await guessWrong(1, address, now);
      expect(await isGuessingBlocked(db, albumId, address, now)).toBe(true);

      // Other addresses and other albums aren't affected
      expect(await isGuessingBlocked(db, albumId, "10.0.0.2", now)).toBe(false);
      expect(await isGuessingBlocked(db, otherAlbumId, address, now)).toBe(false);
    });

    it("are allowed again when the window ends", async () => {
      const start = new Date("2026-12-02T12:00:00Z");
      await guessWrong(limit, address, start);
      const later = new Date(start.getTime() + guessLimits.address.windowMs);
      expect(await isGuessingBlocked(db, albumId, address, later)).toBe(false);

      // The next wrong guess starts a new window
      await guessWrong(1, address, later);
      expect(await isGuessingBlocked(db, albumId, address, later)).toBe(false);
      const [row] = await db
        .select()
        .from(passwordGuesses)
        .where(like(passwordGuesses.key, "address:%"));
      expect(row?.wrongGuesses).toBe(1);
      expect(row?.windowStartedAt).toEqual(later);
    });

    it("are blocked for everyone after very many wrong ones to one album", async () => {
      const now = new Date();
      const perAddress = guessLimits.address.maxWrongGuesses - 1;
      const addresses = Math.ceil(guessLimits.album.maxWrongGuesses / perAddress);
      for (let index = 0; index < addresses; index++) {
        await guessWrong(perAddress, `10.1.0.${index}`, now);
      }
      expect(await isGuessingBlocked(db, albumId, "10.9.9.9", now)).toBe(true);
      expect(await isGuessingBlocked(db, otherAlbumId, "10.9.9.9", now)).toBe(false);
    });

    it("are forgotten once no limit can use them", async () => {
      const start = new Date("2026-12-02T12:00:00Z");
      await guessWrong(1, address, start);
      await removeEndedGuessWindows(db, albumId, new Date(start.getTime() + minutes(30)));
      expect(await db.select().from(passwordGuesses)).toHaveLength(2);
      await removeEndedGuessWindows(db, albumId, new Date(start.getTime() + minutes(61)));
      expect(await db.select().from(passwordGuesses)).toEqual([]);
    });
  });
});
