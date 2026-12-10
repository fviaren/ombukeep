import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { like } from "drizzle-orm";
import type { PageSeenBy } from "@/lib/audience";
import { seenByEveryone } from "@/lib/audience";
import { toAlbumAccess } from "./album-access";
import { createAlbum, deleteAlbum } from "@/server/albums/queries";
import { accessGrants, albumAudiences, albums, passwordGuesses, users } from "@/server/db/schema";
import type { OwnerMembership } from "@/server/members/membership";
import { createPage, updatePage } from "@/server/pages/queries";
import type { UserId } from "@/server/user-id";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import { loadVisitorAlbum } from "@/server/visitor/queries";
import { addTestMember, createTestDatabase, createTestUser } from "@/test/test-database";
import {
  changeAudiencePassword,
  createAudience,
  deleteAudience,
  findAudienceByPassword,
  isPageVisibleTo,
  listAudiences,
  removeEveryonePassword,
  renameAudience,
  setEveryonePassword,
} from "./audiences";
import {
  countActiveGrants,
  countActiveGrantsByAudience,
  createAccessGrant,
  deleteAccessGrants,
  findAccessAsMember,
  findAccessByTokens,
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

  // The ID of an audience, by its name, or "Everyone"
  const audienceOf = async (owner: OwnerMembership, label: string) => {
    const audience = (await listAudiences(db, owner)).find((entry) =>
      label === "Everyone" ? entry.kind === "everyone" : entry.name === label,
    );
    if (!audience) throw new Error(`No audience ${label}`);
    return audience.id;
  };

  const grantFor = async (label: string, now?: Date) =>
    createAccessGrant(db, { albumId, audienceId: await audienceOf(album, label) }, now);

  const accessOf = async (tokens: string[], id = albumId, now?: Date) =>
    (await findAccessByTokens(db, id, tokens, now)).access;

  // With a description, so visitors see it even without photos (ADR 0015)
  const addPage = async (title: string, seenBy: PageSeenBy = seenByEveryone) => {
    const page = await createPage(db, album, {
      title,
      description: "A day to remember.",
      date: null,
      stickerLabel: null,
      seenBy,
    });
    if (!page) throw new Error("Page not created");
    return page.id;
  };

  const onlyFor = (...audienceIds: [string, ...string[]]): PageSeenBy => ({
    visibility: "audiences",
    audienceIds,
  });

  const visiblePageTitles = async (tokens: string[]) => {
    const access = await accessOf(tokens);
    if (!access) return null;
    return (await loadVisitorAlbum(db, access))?.pages.map((page) => page.title) ?? null;
  };

  describe("the password for everyone", () => {
    it("is set, matched and removed for one album only", async () => {
      expect(await findAudienceByPassword(db, albumId, "biscuit loves the beach")).toBeNull();
      expect(await setEveryonePassword(db, album, "biscuit loves the beach")).toBe("done");
      const everyone = await audienceOf(album, "Everyone");
      expect(await findAudienceByPassword(db, albumId, "biscuit loves the beach")).toBe(everyone);
      expect(await findAudienceByPassword(db, albumId, "Biscuit loves the beach")).toBeNull();
      expect(await findAudienceByPassword(db, otherAlbumId, "biscuit loves the beach")).toBeNull();

      await removeEveryonePassword(db, album);
      expect(await findAudienceByPassword(db, albumId, "biscuit loves the beach")).toBeNull();
      expect(await listAudiences(db, album)).toEqual([]);
    });

    it("signs out its devices when changed or removed", async () => {
      await setEveryonePassword(db, album, "first password");
      const before = await grantFor("Everyone");
      await setEveryonePassword(db, album, "second password");
      expect(await accessOf([before.token])).toBeNull();
      expect(await findAudienceByPassword(db, albumId, "first password")).toBeNull();

      const after = await grantFor("Everyone");
      expect(await accessOf([after.token])).not.toBeNull();
      await removeEveryonePassword(db, album);
      expect(await accessOf([after.token])).toBeNull();
    });

    it("is never stored as typed", async () => {
      await setEveryonePassword(db, album, "biscuit loves the beach");
      const rows = await db.select().from(albumAudiences);
      expect(JSON.stringify(rows)).not.toContain("biscuit loves");
    });
  });

  describe("audiences", () => {
    beforeEach(async () => {
      await setEveryonePassword(db, album, "biscuit loves the beach");
      await createAudience(db, album, { name: "Family", password: "grandma knits a scarf" });
    });

    it("each match their own password", async () => {
      expect(await findAudienceByPassword(db, albumId, "grandma knits a scarf")).toBe(
        await audienceOf(album, "Family"),
      );
      expect(await findAudienceByPassword(db, albumId, "nobody knows this")).toBeNull();
    });

    it("are listed with everyone first, then by name", async () => {
      await createAudience(db, album, { name: "around the corner", password: "the corner shop" });
      const labels = (await listAudiences(db, album)).map((entry) => entry.name ?? "Everyone");
      expect(labels).toEqual(["Everyone", "around the corner", "Family"]);
    });

    it("can't share a password or a name within an album", async () => {
      expect(
        await createAudience(db, album, { name: "Friends", password: "biscuit loves the beach" }),
      ).toBe("password-taken");
      expect(await createAudience(db, album, { name: "family", password: "a new password" })).toBe(
        "name-taken",
      );
      expect(await setEveryonePassword(db, album, "grandma knits a scarf")).toBe("password-taken");

      // Another album may use the same ones
      expect(
        await createAudience(db, otherAlbum, { name: "Family", password: "grandma knits a scarf" }),
      ).toBe("done");
    });

    it("are limited to ten per album, the password for everyone included", async () => {
      // Filled directly: hashing eight passwords would make the test slow
      await db.insert(albumAudiences).values(
        Array.from({ length: 8 }, (_, index) => ({
          albumId,
          kind: "named" as const,
          name: `Group ${index}`,
          passwordHash: "not-a-real-hash",
        })),
      );
      expect(await createAudience(db, album, { name: "One more", password: "one more time" })).toBe(
        "limit",
      );
      await removeEveryonePassword(db, album);
      expect(await setEveryonePassword(db, album, "biscuit loves the beach")).toBe("done");
      await removeEveryonePassword(db, album);
      await createAudience(db, album, { name: "Last", password: "the last password" });
      expect(await setEveryonePassword(db, album, "biscuit loves the beach")).toBe("limit");
    });

    it("are renamed", async () => {
      const family = await audienceOf(album, "Family");
      expect(await renameAudience(db, album, family, "Grandparents")).toBe("done");
      expect(await audienceOf(album, "Grandparents")).toBe(family);
    });

    it("sign out only their own devices when their password changes", async () => {
      const family = await grantFor("Family");
      const everyone = await grantFor("Everyone");
      const familyId = await audienceOf(album, "Family");
      expect(await changeAudiencePassword(db, album, familyId, "a scarf for biscuit")).toBe("done");

      expect(await accessOf([family.token])).toBeNull();
      expect(await accessOf([everyone.token])).not.toBeNull();
      expect(await findAudienceByPassword(db, albumId, "a scarf for biscuit")).toBe(familyId);
    });

    it("sign out their devices when deleted", async () => {
      const family = await grantFor("Family");
      const everyone = await grantFor("Everyone");
      expect(await deleteAudience(db, album, await audienceOf(album, "Family"))).toBe("done");
      expect(await accessOf([family.token])).toBeNull();
      expect(await accessOf([everyone.token])).not.toBeNull();
    });

    it("are only changed through their own album", async () => {
      await setEveryonePassword(db, otherAlbum, "a trip to the sea");
      const family = await audienceOf(album, "Family");
      expect(await renameAudience(db, otherAlbum, family, "Hacked")).toBe("not-found");
      expect(await changeAudiencePassword(db, otherAlbum, family, "hacked password")).toBe(
        "not-found",
      );
      expect(await deleteAudience(db, otherAlbum, family)).toBe("not-found");
      expect(await renameAudience(db, album, "not-a-uuid", "Hacked")).toBe("not-found");
      expect(await audienceOf(album, "Family")).toBe(family);
    });

    it("can't rename the password for everyone", async () => {
      const everyone = await audienceOf(album, "Everyone");
      expect(await renameAudience(db, album, everyone, "Everybody")).toBe("not-found");
    });
  });

  describe("pages seen by audiences", () => {
    let familyId: string;
    let friendsId: string;

    beforeEach(async () => {
      await setEveryonePassword(db, album, "biscuit loves the beach");
      await createAudience(db, album, { name: "Family", password: "grandma knits a scarf" });
      await createAudience(db, album, { name: "Friends", password: "biscuit and friends" });
      familyId = await audienceOf(album, "Family");
      friendsId = await audienceOf(album, "Friends");
      await addPage("At the beach");
      await addPage("Sunday lunch", onlyFor(familyId));
      await addPage("The party", onlyFor(familyId, friendsId));
    });

    it("are only those for everyone or for the device's audiences", async () => {
      const everyone = await grantFor("Everyone");
      const family = await grantFor("Family");
      const friends = await grantFor("Friends");
      expect(await visiblePageTitles([everyone.token])).toEqual(["At the beach"]);
      expect(await visiblePageTitles([family.token])).toEqual([
        "At the beach",
        "Sunday lunch",
        "The party",
      ]);
      expect(await visiblePageTitles([friends.token])).toEqual(["At the beach", "The party"]);
    });

    it("add up when a device has entered several passwords", async () => {
      const everyone = await grantFor("Everyone");
      const friends = await grantFor("Friends");
      expect(await visiblePageTitles([everyone.token, friends.token])).toEqual([
        "At the beach",
        "The party",
      ]);
    });

    it("are checked one page at a time when a password is entered", async () => {
      const [, lunch] =
        (await loadVisitorAlbum(db, toAlbumAccess(albumId, "member", { kind: "all" })))?.pages ??
        [];
      const lunchId = lunch?.id ?? "";
      expect(await isPageVisibleTo(db, lunchId, familyId)).toBe(true);
      expect(await isPageVisibleTo(db, lunchId, friendsId)).toBe(false);
      expect(await isPageVisibleTo(db, lunchId, await audienceOf(album, "Everyone"))).toBe(false);
    });

    it("stay hidden from every visitor once all their audiences are deleted", async () => {
      await deleteAudience(db, album, familyId);
      const everyone = await grantFor("Everyone");
      const friends = await grantFor("Friends");
      expect(await visiblePageTitles([everyone.token, friends.token])).toEqual([
        "At the beach",
        "The party",
      ]);
    });

    it("ignore audiences of another album", async () => {
      await createAudience(db, otherAlbum, { name: "Strangers", password: "we are strangers" });
      const strangers = await audienceOf(otherAlbum, "Strangers");
      const pageId = await addPage("Only ours", onlyFor(strangers));
      const everyone = await grantFor("Everyone");
      expect(await visiblePageTitles([everyone.token])).toEqual(["At the beach"]);
      expect(await isPageVisibleTo(db, pageId, strangers)).toBe(false);
    });

    it("open up only when an update says so", async () => {
      const pageId = await addPage("Later for everyone", onlyFor(friendsId));
      const everyone = await grantFor("Everyone");
      expect(await visiblePageTitles([everyone.token])).toEqual(["At the beach"]);
      await updatePage(db, album, pageId, {
        title: "Later for everyone",
        description: "A day to remember.",
        date: null,
        stickerLabel: null,
        seenBy: seenByEveryone,
      });
      expect(await visiblePageTitles([everyone.token])).toEqual([
        "At the beach",
        "Later for everyone",
      ]);
    });
  });

  describe("access grants", () => {
    beforeEach(async () => {
      await setEveryonePassword(db, album, "biscuit loves the beach");
      await setEveryonePassword(db, otherAlbum, "a trip to the sea");
    });

    it("open only their own album, with the right token", async () => {
      const { token } = await grantFor("Everyone");
      const everyone = await audienceOf(album, "Everyone");
      expect(await accessOf([token])).toEqual({
        albumId,
        via: "grant",
        scope: { kind: "audiences", audienceIds: [everyone] },
      });
      expect(await accessOf([token], otherAlbumId)).toBeNull();
      expect(await accessOf([`${token}x`])).toBeNull();
      expect(await accessOf([token], "not-a-uuid")).toBeNull();
      expect(await accessOf([])).toBeNull();
    });

    it("tell which of a device's tokens still work", async () => {
      const { token } = await grantFor("Everyone");
      const result = await findAccessByTokens(db, albumId, ["stale-token", token]);
      expect(result.validTokens).toEqual([token]);
    });

    it("store only a hash of the token", async () => {
      const { token } = await grantFor("Everyone");
      const [row] = await db.select().from(accessGrants);
      expect(row?.tokenHash).not.toContain(token);
      expect(row?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    });

    it("last about a year", async () => {
      const now = new Date("2026-12-02T12:00:00Z");
      const { token, expiresAt } = await grantFor("Everyone", now);
      expect(expiresAt.getTime() - now.getTime()).toBe(grantLifetimeMs);
      const almost = new Date(expiresAt.getTime() - 1000);
      expect(await accessOf([token], albumId, almost)).not.toBeNull();
      expect(await accessOf([token], albumId, expiresAt)).toBeNull();
    });

    it("are counted per audience", async () => {
      await createAudience(db, album, { name: "Family", password: "grandma knits a scarf" });
      await grantFor("Everyone");
      await grantFor("Everyone");
      await grantFor("Family");
      const counts = await countActiveGrantsByAudience(db, album);
      expect(counts.get(await audienceOf(album, "Everyone"))).toBe(2);
      expect(counts.get(await audienceOf(album, "Family"))).toBe(1);
      expect(await countActiveGrants(db, album)).toBe(3);
    });

    it("are all revoked at once, for one album only", async () => {
      await createAudience(db, album, { name: "Family", password: "grandma knits a scarf" });
      const { token } = await grantFor("Everyone");
      const family = await grantFor("Family");
      const other = await createAccessGrant(db, {
        albumId: otherAlbumId,
        audienceId: await audienceOf(otherAlbum, "Everyone"),
      });

      await revokeAccessGrants(db, album);
      expect(await accessOf([token, family.token])).toBeNull();
      expect(await countActiveGrants(db, album)).toBe(0);
      expect(await accessOf([other.token], otherAlbumId)).not.toBeNull();
    });

    it("can be given up by the device that holds them", async () => {
      const mine = await grantFor("Everyone");
      const theirs = await grantFor("Everyone");
      await deleteAccessGrants(db, albumId, [mine.token]);
      expect(await accessOf([mine.token])).toBeNull();
      expect(await accessOf([theirs.token])).not.toBeNull();
    });

    it("are removed once expired or revoked", async () => {
      const now = new Date();
      await grantFor("Everyone", new Date(now.getTime() - grantLifetimeMs - 1000));
      const current = await grantFor("Everyone", now);
      await createAccessGrant(db, {
        albumId: otherAlbumId,
        audienceId: await audienceOf(otherAlbum, "Everyone"),
      });
      await revokeAccessGrants(db, otherAlbum);

      await removeUnusableGrants(db, albumId, now);
      await removeUnusableGrants(db, otherAlbumId, now);
      expect(await db.select().from(accessGrants)).toHaveLength(1);
      expect(await accessOf([current.token])).not.toBeNull();
    });

    it("go with their album", async () => {
      await grantFor("Everyone");
      await deleteAlbum(db, album);
      expect(await db.select().from(accessGrants)).toEqual([]);
    });
  });

  describe("members", () => {
    it("never need a grant, and nobody else gets their access", async () => {
      const all = { albumId, via: "member", scope: { kind: "all" } };
      expect(await findAccessAsMember(db, alice, albumId)).toEqual(all);
      expect(await findAccessAsMember(db, bob, albumId)).toBeNull();

      await addTestMember(db, albumId, bob, "editor");
      expect(await findAccessAsMember(db, bob, albumId)).toEqual(all);
      expect(await findAccessAsMember(db, bob, otherAlbumId)).toBeNull();
    });

    it("preview as everyone by default, or as the audience they choose", async () => {
      await createAudience(db, album, { name: "Family", password: "grandma knits a scarf" });
      const family = await audienceOf(album, "Family");
      const asAudience = (id: string) => ({
        albumId,
        via: "member",
        scope: { kind: "audiences", audienceIds: [id] },
      });
      // Without a password for everyone, the first named audience
      expect(await findAccessAsMember(db, alice, albumId)).toEqual(asAudience(family));

      await setEveryonePassword(db, album, "biscuit loves the beach");
      const everyone = await audienceOf(album, "Everyone");
      expect(await findAccessAsMember(db, alice, albumId)).toEqual(asAudience(everyone));
      expect(await findAccessAsMember(db, alice, albumId, family)).toEqual(asAudience(family));

      // An audience of another album, or nonsense, falls back to the default
      await setEveryonePassword(db, otherAlbum, "a trip to the sea");
      const stranger = await audienceOf(otherAlbum, "Everyone");
      expect(await findAccessAsMember(db, alice, albumId, stranger)).toEqual(asAudience(everyone));
      expect(await findAccessAsMember(db, alice, albumId, "1")).toEqual(asAudience(everyone));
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
