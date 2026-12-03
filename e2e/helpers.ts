import AxeBuilder from "@axe-core/playwright";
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
export const assignOwnIpAddress = async (page: Page) => {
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

export const createAlbum = async (page: Page, title: string, description = "") => {
  await page.getByRole("link", { name: "New album" }).first().click();
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Description (optional)").fill(description);
  await page.getByRole("button", { name: "Create album" }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
};

export type NewPage = { title: string; date?: (page: Page) => Promise<void> };

export const addPage = async (page: Page, { title, date }: NewPage) => {
  await page.getByRole("link", { name: "Add page" }).click();
  await page.getByLabel("Title").fill(title);
  await date?.(page);
  await page.getByRole("button", { name: "Add page" }).click();
  await expect(page.getByRole("heading", { level: 3, name: title })).toBeVisible();
};

// The WCAG rules every screen is checked against
export const expectNoAccessibilityViolations = async (page: Page) => {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
};

// Opens a page from its album and reads the short link printed on its sticker
export const openPageAndReadShortLink = async (page: Page, title: string) => {
  await page.getByRole("link", { name: title, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  const shortLink = await page.getByText(/\/p\/[a-z0-9]{8}$/).textContent();
  if (!shortLink) throw new Error("No short link on the page");
  return { pageUrl: page.url(), shortLink };
};
