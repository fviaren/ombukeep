import { expect, test } from "@playwright/test";

// The cleanup deletes files and resets the demo, so only Vercel's cron, with
// the project's secret, may start it. The test server has no secret set, so
// it refuses everyone.
test("the daily cleanup refuses requests without the cron secret", async ({ request }) => {
  const path = "/api/cron/daily-cleanup";
  expect((await request.get(path)).status()).toBe(401);
  const guessed = await request.get(path, { headers: { authorization: "Bearer guess" } });
  expect(guessed.status()).toBe(401);
  expect((await request.get(path, { headers: { authorization: "" } })).status()).toBe(401);
});
