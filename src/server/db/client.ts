import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { env } from "@/server/env";
import * as schema from "./schema";

// Neon when deployed, PGlite locally and in tests (ADR 0008)
const createDatabase = () => {
  if (env.DATABASE_URL) {
    return { kind: "neon", db: drizzleNeon({ client: neon(env.DATABASE_URL), schema }) } as const;
  }
  // The build runs several workers that never query the database, and
  // PGlite allows one process per folder, so the build gets a throwaway one
  if (process.env.NEXT_PHASE === "phase-production-build") {
    return { kind: "pglite", db: drizzlePglite({ client: new PGlite(), schema }) } as const;
  }
  // PGlite creates only the last folder, and right after npm ci the parent
  // folders don't exist yet
  const dataDir = path.resolve(env.PGLITE_DATA_DIR);
  mkdirSync(dataDir, { recursive: true });
  return { kind: "pglite", db: drizzlePglite({ client: new PGlite(dataDir), schema }) } as const;
};

type DatabaseConnection = ReturnType<typeof createDatabase>;

// One connection per server process. Kept on globalThis because hot reloading
// in development re-runs this module, and PGlite allows one owner per folder.
const globalForDatabase = globalThis as typeof globalThis & {
  databaseConnection?: DatabaseConnection;
};

const connection = (globalForDatabase.databaseConnection ??= createDatabase());

export const db = connection.db;

export type Database = typeof db;

export const prepareDatabase = async () => {
  // Neon is migrated during the Vercel build; PGlite on server start
  if (connection.kind === "pglite") {
    await migratePglite(connection.db, {
      migrationsFolder: path.resolve(process.cwd(), "drizzle"),
    });
  }
};
