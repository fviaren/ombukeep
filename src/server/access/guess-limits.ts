import "server-only";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { passwordGuesses } from "@/server/db/schema";

const minute = 60 * 1000;

// Album passwords are easy to remember, so guessing must be slow (ADR 0001).
// The per-album limit is much higher than the per-address one, so someone
// guessing from one place can't lock everyone else out.
export const guessLimits = {
  address: { maxWrongGuesses: 10, windowMs: 15 * minute },
  album: { maxWrongGuesses: 100, windowMs: 60 * minute },
} as const;

type Scope = keyof typeof guessLimits;

const keyFor = (scope: Scope, albumId: string, address: string) =>
  scope === "album" ? `album:${albumId}` : `address:${address}:album:${albumId}`;

const scopes = Object.keys(guessLimits) as Scope[];

export const isGuessingBlocked = async (
  db: Database,
  albumId: string,
  address: string,
  now = new Date(),
) => {
  const rows = await db
    .select()
    .from(passwordGuesses)
    .where(
      inArray(
        passwordGuesses.key,
        scopes.map((scope) => keyFor(scope, albumId, address)),
      ),
    );
  return scopes.some((scope) => {
    const limit = guessLimits[scope];
    const row = rows.find((candidate) => candidate.key === keyFor(scope, albumId, address));
    return (
      row !== undefined &&
      row.windowStartedAt.getTime() > now.getTime() - limit.windowMs &&
      row.wrongGuesses >= limit.maxWrongGuesses
    );
  });
};

export const recordWrongGuess = async (
  db: Database,
  albumId: string,
  address: string,
  now = new Date(),
) => {
  for (const scope of scopes) {
    const windowStart = new Date(now.getTime() - guessLimits[scope].windowMs);
    // A window that has ended starts again from this guess
    const hasEnded = sql`${passwordGuesses.windowStartedAt} <= ${windowStart.toISOString()}::timestamptz`;
    await db
      .insert(passwordGuesses)
      .values({
        key: keyFor(scope, albumId, address),
        albumId,
        windowStartedAt: now,
        wrongGuesses: 1,
      })
      .onConflictDoUpdate({
        target: passwordGuesses.key,
        set: {
          wrongGuesses: sql`case when ${hasEnded} then 1 else ${passwordGuesses.wrongGuesses} + 1 end`,
          windowStartedAt: sql`case when ${hasEnded} then ${now.toISOString()}::timestamptz else ${passwordGuesses.windowStartedAt} end`,
        },
      });
  }
};

export const removeEndedGuessWindows = (db: Database, albumId: string, now = new Date()) =>
  db
    .delete(passwordGuesses)
    .where(
      and(
        eq(passwordGuesses.albumId, albumId),
        lt(passwordGuesses.windowStartedAt, new Date(now.getTime() - guessLimits.album.windowMs)),
      ),
    );
