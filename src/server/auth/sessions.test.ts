import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sessions, users } from "@/server/db/schema";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import { createTestDatabase, createTestUser } from "@/test/test-database";
import { listActiveSessions } from "./sessions";

const dayMs = 24 * 60 * 60 * 1000;

describe("the devices on the account page", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  const now = new Date(Date.UTC(2026, 11, 10, 12));

  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  beforeEach(async () => {
    await db.delete(users);
  });

  const addSession = async (
    userId: string,
    { daysAgo, expiresInDays }: { daysAgo: number; expiresInDays: number },
  ) => {
    const id = crypto.randomUUID();
    await db.insert(sessions).values({
      id,
      userId,
      token: crypto.randomUUID(),
      userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0",
      createdAt: new Date(now.getTime() - daysAgo * dayMs),
      expiresAt: new Date(now.getTime() + expiresInDays * dayMs),
    });
    return id;
  };

  it("lists only your own sessions, including ones signed in days ago", async () => {
    const alice = await createTestUser(db, "alice");
    const bob = await createTestUser(db, "bob");
    const today = await addSession(alice, { daysAgo: 0, expiresInDays: 30 });
    const lastWeek = await addSession(alice, { daysAgo: 7, expiresInDays: 23 });
    await addSession(bob, { daysAgo: 0, expiresInDays: 30 });

    const listed = await listActiveSessions(db, toUserIdFromVerifiedSession(alice), now);

    expect(listed.map((session) => session.id)).toEqual([today, lastWeek]);
  });

  it("leaves out sessions that have expired", async () => {
    const alice = await createTestUser(db, "alice");
    const current = await addSession(alice, { daysAgo: 1, expiresInDays: 29 });
    await addSession(alice, { daysAgo: 31, expiresInDays: -1 });

    const listed = await listActiveSessions(db, toUserIdFromVerifiedSession(alice), now);

    expect(listed.map((session) => session.id)).toEqual([current]);
  });
});
