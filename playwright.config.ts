import { defineConfig, devices } from "@playwright/test";

const screenshotTests = "**/screenshots.spec.ts";
const conversionTests = "**/convert-video.spec.ts";

// E2E_PORT picks another port when 3100 is taken by something else
const port = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // Gentle on a laptop; GitHub runners use their default
  workers: process.env.CI ? undefined : 2,
  timeout: process.env.CI ? 30_000 : 60_000,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // Sign-up hashes a password and checks it against known breaches, which
  // takes a few seconds when many tests run at once
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  // WebKit stands in for Safari, which matters for iPhones
  projects: [
    {
      name: "chromium",
      testIgnore: [screenshotTests, conversionTests],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "webkit",
      testIgnore: [screenshotTests, conversionTests],
      use: { ...devices["Desktop Safari"] },
    },
    // Playwright's own browsers can't encode H.264, so converting videos is
    // tested in a regular one: GitHub's runners have Chrome, Windows has Edge
    {
      name: "conversion",
      testMatch: conversionTests,
      use: { ...devices["Desktop Chrome"], channel: process.env.CI ? "chrome" : "msedge" },
    },
    // Fonts render a little differently on every system, so screenshots are
    // only compared on CI's Linux runners. The "Update screenshots" workflow
    // takes new ones when the design changes on purpose.
    ...(process.env.CI
      ? [{ name: "screenshots", testMatch: screenshotTests, use: { ...devices["Desktop Chrome"] } }]
      : []),
  ],
  snapshotPathTemplate: "{testDir}/__screenshots__/{testFilePath}/{arg}{ext}",
  // Tests run against a production build, like the real site, on a fresh
  // PGlite database, with emails written to files (ADR 0008)
  webServer: {
    command: `node e2e/reset-test-data.mjs && npm run build && npm run start -- --port ${port}`,
    // A real page, not just an open port: the first request also sets up the
    // database and the demo account
    url: `http://localhost:${port}/sign-in`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    env: {
      PGLITE_DATA_DIR: "node_modules/.cache/scrapbook-pglite-e2e",
      EMAIL_OUTBOX_DIR: "node_modules/.cache/scrapbook-e2e-outbox",
      PHOTO_STORAGE_DIR: "node_modules/.cache/scrapbook-photos-e2e",
      BETTER_AUTH_URL: `http://localhost:${port}`,
      DEMO_ACCOUNT: "on",
      SIGNUP_MODE: "open",
    },
  },
});
