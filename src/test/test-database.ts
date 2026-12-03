import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/server/db/schema";

// A fresh in-memory Postgres with the real migrations applied (ADR 0003)
export const createTestDatabase = async () => {
  const db = drizzle({ client: new PGlite(), schema });
  await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "drizzle") });
  return db;
};

export const createTestUser = async (
  db: Awaited<ReturnType<typeof createTestDatabase>>,
  name: string,
) => {
  const id = crypto.randomUUID();
  await db.insert(schema.users).values({ id, name, email: `${name}@example.com` });
  return id;
};

// Adds someone to an album directly, for tests that don't go through an
// invitation
export const addTestMember = async (
  db: Awaited<ReturnType<typeof createTestDatabase>>,
  albumId: string,
  userId: string,
  role: schema.AlbumRole,
) => {
  await db.insert(schema.albumMembers).values({ albumId, userId, role });
};
