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

// PGlite writes its files from inside this process. Stopping the server with
// Ctrl+C in the middle of a write can damage them, so close it first.
const closeOnExit = (client: PGlite) => {
  const close = async () => {
    await client.close().catch(() => undefined);
    process.exit(0);
  };
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
};

export const prepareDatabase = async () => {
  // Neon is migrated during the Vercel build; PGlite on server start
  if (connection.kind !== "pglite") return;
  try {
    await migratePglite(connection.db, {
      migrationsFolder: path.resolve(process.cwd(), "drizzle"),
    });
  } catch (error) {
    throw new Error(
      `The local database in ${env.PGLITE_DATA_DIR} couldn't be opened. If it was damaged, ` +
        "stop the server and delete that folder: a fresh one, with the demo account, is " +
        "created on the next start. Only local test data is lost.",
      { cause: error },
    );
  }
  closeOnExit(connection.db.$client);
};
