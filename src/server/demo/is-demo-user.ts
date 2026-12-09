import "server-only";
import { eq } from "drizzle-orm";
import { demo } from "@/content/demo";
import type { Database } from "@/server/db/client";
import { users } from "@/server/db/schema";
import type { UserId } from "@/server/user-id";

// The demo's login is public, so anything it could use to reach other people
// or fill the free storage is turned off (ADR 0010, ADR 0020)
export const isDemoUser = async (db: Database, userId: UserId) => {
  const [row] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId));
  return row?.email === demo.email;
};
