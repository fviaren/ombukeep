import { defineConfig, devices } from "@playwright/test";

const port = 3100;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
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
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  // Tests run against a production build, like the real site, on a fresh
  // PGlite database, with emails written to files (ADR 0008)
  webServer: {
    command: `node e2e/reset-test-data.mjs && npm run build && npm run start -- --port ${port}`,
    port,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    env: {
      PGLITE_DATA_DIR: "node_modules/.cache/scrapbook-pglite-e2e",
      EMAIL_OUTBOX_DIR: "node_modules/.cache/scrapbook-e2e-outbox",
      BETTER_AUTH_URL: `http://localhost:${port}`,
      DEMO_ACCOUNT: "on",
      SIGNUP_MODE: "open",
    },
  },
});
