import { timingSafeEqual } from "node:crypto";
import { runDailyCleanup } from "@/server/cleanup/daily-cleanup";
import { db } from "@/server/db/client";
import { env } from "@/server/env";
import { photoStorage } from "@/server/storage/storage";

// Resetting the demo stores its photos again, which takes longer than the
// default limit
export const maxDuration = 60;

// Vercel's cron sends the project's CRON_SECRET as a bearer token. Without a
// secret set, nothing may start the cleanup.
const isFromCron = (request: Request) => {
  if (!env.CRON_SECRET) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${env.CRON_SECRET}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
};

export const GET = async (request: Request) => {
  if (!isFromCron(request)) return new Response(null, { status: 401 });
  const summary = await runDailyCleanup(db, photoStorage, {
    now: new Date(),
    resetDemo: env.DEMO_ACCOUNT === "on",
  });
  const failed = Object.values(summary).some((part) => !part.ok);
  return Response.json(summary, { status: failed ? 500 : 200 });
};
