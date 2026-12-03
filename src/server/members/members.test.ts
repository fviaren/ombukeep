import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { demo } from "@/content/demo";
import { createAlbum, deleteAlbum } from "@/server/albums/queries";
import { albums, users } from "@/server/db/schema";
import type { UserId } from "@/server/user-id";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import { addTestMember, createTestDatabase, createTestUser } from "@/test/test-database";
import {
  acceptInvitation,
  cancelInvitation,
  invitationLifetimeMs,
  invitationLimit,
  inviteMember,
  listPendingInvitations,
  lookUpInvitation,
  maskEmail,
} from "./invitations";
import type { OwnerMembership } from "./membership";
import { findMembership } from "./membership";
import { changeMemberRole, leaveAlbum, listMembers, removeMember } from "./queries";

describe("album members", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  let alice: UserId;
  let bob: UserId;
  let carol: UserId;
  let album: OwnerMembership;

  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  beforeEach(async () => {
    await db.delete(albums);
    await db.delete(users);
    alice = toUserIdFromVerifiedSession(await createTestUser(db, "alice"));
    bob = toUserIdFromVerifiedSession(await createTestUser(db, "bob"));
    carol = toUserIdFromVerifiedSession(await createTestUser(db, "carol"));
    album = (await createAlbum(db, alice, { title: "Biscuit", description: null })).ownership;
  });

  const roleOf = async (userId: UserId) =>
    (await findMembership(db, userId, album.albumId))?.role ?? null;

  const membershipOf = async (userId: UserId) => {
    const membership = await findMembership(db, userId, album.albumId);
    if (!membership) throw new Error("Not a member");
    return membership;
  };

  describe("roles", () => {
    it("lists owners first, then everyone in the order they joined", async () => {
      await addTestMember(db, album.albumId, bob, "editor");
      await addTestMember(db, album.albumId, carol, "owner");
      const members = await listMembers(db, album);
      expect(members.map((member) => [member.name, member.role])).toEqual([
        ["alice", "owner"],
        ["carol", "owner"],
        ["bob", "editor"],
      ]);
    });

    it("lets an owner make an editor an owner, and back", async () => {
      await addTestMember(db, album.albumId, bob, "editor");
      expect(await changeMemberRole(db, album, bob, "owner")).toBe("done");
      expect(await roleOf(bob)).toBe("owner");
      expect(await changeMemberRole(db, album, bob, "editor")).toBe("done");
      expect(await roleOf(bob)).toBe("editor");
    });

    it("never leaves an album without an owner", async () => {
      await addTestMember(db, album.albumId, bob, "editor");
      expect(await changeMemberRole(db, album, alice, "editor")).toBe("last-owner");
      expect(await removeMember(db, album, alice)).toBe("last-owner");
      expect(await leaveAlbum(db, album)).toBe("last-owner");
      expect(await roleOf(alice)).toBe("owner");

      // With a second owner, the first may step down or leave
      await changeMemberRole(db, album, bob, "owner");
      expect(await changeMemberRole(db, album, alice, "editor")).toBe("done");
      expect(await leaveAlbum(db, await membershipOf(alice))).toBe("done");
      expect(await roleOf(alice)).toBeNull();
      expect(await roleOf(bob)).toBe("owner");
    });

    it("lets an owner remove members, and anyone else leave", async () => {
      await addTestMember(db, album.albumId, bob, "editor");
      await addTestMember(db, album.albumId, carol, "editor");
      expect(await removeMember(db, album, bob)).toBe("done");
      expect(await leaveAlbum(db, await membershipOf(carol))).toBe("done");
      expect(await listMembers(db, album)).toHaveLength(1);
    });

    it("changes nobody outside the album", async () => {
      const other = (await createAlbum(db, bob, { title: "Bob's", description: null })).ownership;
      expect(await changeMemberRole(db, album, bob, "editor")).toBe("not-found");
      expect(await removeMember(db, album, bob)).toBe("not-found");
      expect(await removeMember(db, album, "not-a-user")).toBe("not-found");
      expect((await findMembership(db, bob, other.albumId))?.role).toBe("owner");
    });
  });

  describe("invitations", () => {
    const bobs = { email: "bob@example.com" };

    const invite = async (email: string, role: "owner" | "editor" = "editor", now = new Date()) => {
      const result = await inviteMember(db, album, { email, role }, now);
      if (result.status !== "invited") throw new Error(`Not invited: ${result.status}`);
      return result;
    };

    it("let the invited address join, once, with the chosen role", async () => {
      const { token } = await invite("Bob@Example.com ", "editor");

      const lookup = await lookUpInvitation(db, token, { userId: bob, ...bobs });
      expect(lookup).toEqual({
        status: "open",
        invitation: expect.objectContaining({
          albumTitle: "Biscuit",
          inviterName: "alice",
          email: "bob@example.com",
          role: "editor",
        }),
      });

      const accepted = await acceptInvitation(db, token, { userId: bob, ...bobs });
      expect(accepted.status).toBe("joined");
      expect(await roleOf(bob)).toBe("editor");

      // The used link leads the new member in, and nobody else anywhere
      expect(await lookUpInvitation(db, token, { userId: bob, ...bobs })).toEqual({
        status: "member",
        albumId: album.albumId,
      });
      expect(
        await acceptInvitation(db, token, { userId: carol, email: "bob@example.com" }),
      ).toEqual({ status: "ended" });
      expect(await roleOf(carol)).toBeNull();
    });

    it("are useless to anyone signed in with another address", async () => {
      const { token } = await invite("bob@example.com");
      const carols = { userId: carol, email: "carol@example.com" };

      expect(await lookUpInvitation(db, token, carols)).toEqual({
        status: "other-email",
        maskedEmail: "b•••@example.com",
      });
      expect(await acceptInvitation(db, token, carols)).toEqual({
        status: "other-email",
        maskedEmail: "b•••@example.com",
      });
      expect(await roleOf(carol)).toBeNull();
    });

    it("end after a week", async () => {
      const now = new Date("2026-12-03T12:00:00Z");
      const { token, expiresAt } = await invite("bob@example.com", "editor", now);
      expect(expiresAt.getTime() - now.getTime()).toBe(invitationLifetimeMs);

      expect(await acceptInvitation(db, token, { userId: bob, ...bobs }, expiresAt)).toEqual({
        status: "ended",
      });
      expect(await roleOf(bob)).toBeNull();
    });

    it("can be cancelled, and only from their own album", async () => {
      const { token } = await invite("bob@example.com");
      const [pending] = await listPendingInvitations(db, album);
      const other = (await createAlbum(db, carol, { title: "Carol's", description: null }))
        .ownership;

      expect(await cancelInvitation(db, other, pending?.id ?? "")).toBe(false);
      expect(await cancelInvitation(db, album, "not-a-uuid")).toBe(false);
      expect(await cancelInvitation(db, album, pending?.id ?? "")).toBe(true);

      expect(await listPendingInvitations(db, album)).toEqual([]);
      expect(await acceptInvitation(db, token, { userId: bob, ...bobs })).toEqual({
        status: "ended",
      });
    });

    it("replace the earlier link when the same address is invited again", async () => {
      const first = await invite("bob@example.com", "editor");
      const second = await invite("bob@example.com", "owner");

      expect(await listPendingInvitations(db, album)).toEqual([
        expect.objectContaining({ email: "bob@example.com", role: "owner" }),
      ]);
      expect((await acceptInvitation(db, first.token, { userId: bob, ...bobs })).status).toBe(
        "ended",
      );
      expect((await acceptInvitation(db, second.token, { userId: bob, ...bobs })).status).toBe(
        "joined",
      );
      expect(await roleOf(bob)).toBe("owner");
    });

    it("aren't sent to someone who's already a member", async () => {
      await addTestMember(db, album.albumId, bob, "editor");
      expect(await inviteMember(db, album, { email: "BOB@example.com", role: "owner" })).toEqual({
        status: "already-member",
      });
    });

    it("are never sent from the demo account", async () => {
      const demoUser = toUserIdFromVerifiedSession(crypto.randomUUID());
      await db.insert(users).values({ id: demoUser, name: "Demo", email: demo.email });
      const demoAlbum = (await createAlbum(db, demoUser, { title: "Demo", description: null }))
        .ownership;

      expect(
        await inviteMember(db, demoAlbum, { email: "bob@example.com", role: "editor" }),
      ).toEqual({ status: "demo" });
      expect(await listPendingInvitations(db, demoAlbum)).toEqual([]);
    });

    it("are limited per account and day, even across deleted albums", async () => {
      const now = new Date("2026-12-03T12:00:00Z");
      for (let index = 0; index < invitationLimit.maxPerWindow - 1; index++) {
        await invite(`guest${index}@example.com`, "editor", now);
      }
      // Deleting the album doesn't give the account new invitations
      await deleteAlbum(db, album);
      album = (await createAlbum(db, alice, { title: "Again", description: null })).ownership;
      await invite("last@example.com", "editor", now);

      expect(
        await inviteMember(db, album, { email: "x@example.com", role: "editor" }, now),
      ).toEqual({ status: "limit" });

      const nextDay = new Date(now.getTime() + invitationLimit.windowMs);
      expect(
        (await inviteMember(db, album, { email: "bob@example.com", role: "editor" }, nextDay))
          .status,
      ).toBe("invited");
    });
  });

  it("masks an address so only its owner recognises it", () => {
    expect(maskEmail("jane.doe@example.com")).toBe("j•••@example.com");
  });
});
