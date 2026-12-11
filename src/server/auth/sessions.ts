import "server-only";
import { and, desc, eq, gt } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { sessions } from "@/server/db/schema";
import type { UserId } from "@/server/user-id";

// The devices someone is signed in on, for their account page. Read here
// rather than through Better Auth's list, which refuses once a sign-in is a
// day old: that check suits sensitive actions, and seeing your own devices
// isn't one.
export const listActiveSessions = async (db: Database, userId: UserId, now = new Date()) =>
  db
    .select({ id: sessions.id, userAgent: sessions.userAgent, createdAt: sessions.createdAt })
    .from(sessions)
    .where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, now)))
    .orderBy(desc(sessions.createdAt));
