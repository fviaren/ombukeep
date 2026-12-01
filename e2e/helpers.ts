import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";

const outbox = path.resolve("node_modules/.cache/scrapbook-e2e-outbox");

type OutboxEmail = { to: string; subject: string; link: string };

// Waits for the newest email to an address in the test outbox
export const readLatestEmail = async (to: string, subjectPattern: RegExp) => {
  let found: OutboxEmail | undefined;
  await expect
    .poll(
      async () => {
        const files = (await readdir(outbox).catch(() => [])).sort().reverse();
        for (const file of files) {
          const email = JSON.parse(await readFile(path.join(outbox, file), "utf8")) as OutboxEmail;
          if (email.to === to && subjectPattern.test(email.subject)) {
            found = email;
            return true;
          }
        }
        return false;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  if (!found) throw new Error(`No email to ${to}`);
  return found;
};

export const uniqueEmail = (label: string) =>
  `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;

// Rate limits are per IP address, and every test comes from localhost. A made-up
// address per test keeps tests from using up each other's attempts.
export const useOwnIpAddress = async (page: Page) => {
  const part = () => Math.floor(Math.random() * 250) + 1;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${part()}.${part()}.${part()}` });
};

// Random enough not to appear in any data breach
export const strongPassword = () => `scrapbook-${crypto.randomUUID()}`;

export const signUpAndVerify = async (page: Page, name: string) => {
  const email = uniqueEmail(name.toLowerCase());
  const password = strongPassword();
  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();

  const verification = await readLatestEmail(email, /confirm your email/i);
  await page.goto(verification.link);
  await expect(page.getByRole("heading", { name: "Your albums" })).toBeVisible();
  return { email, password };
};

export const signIn = async (page: Page, email: string, password: string) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
};
