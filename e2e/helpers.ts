import AxeBuilder from "@axe-core/playwright";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Browser, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { demo } from "../src/content/demo";
import { testVideoAlbum } from "../src/content/test-videos";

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

export type NewPage = {
  title: string;
  // Visitors only see pages with photos or a description (ADR 0015)
  description?: string;
  date?: (page: Page) => Promise<void>;
  // The audience the page is limited to (ADR 0011)
  onlyFor?: string;
};

export const addPage = async (page: Page, { title, description, date, onlyFor }: NewPage) => {
  await page.getByRole("link", { name: "Add page" }).click();
  await page.getByLabel("Title").fill(title);
  if (description) await page.getByLabel("Description (optional)").fill(description);
  await date?.(page);
  if (onlyFor) {
    await page.getByLabel("Only certain groups").check();
    await page.getByLabel(onlyFor, { exact: true }).check();
  }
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

// A visitor on their own phone: a separate browser, with no cookies, coming
// from its own address
export const openVisitorPhone = async (browser: Browser) => {
  const context = await browser.newContext();
  const visitor = await context.newPage();
  await assignOwnIpAddress(visitor);
  return visitor;
};

// Next.js adds its own hidden alert for route changes, so look in the content
export const alertOn = (visitor: Page) => visitor.getByRole("main").getByRole("alert");

// Waits for the server's answer: a wrong guess shows the same alert as the
// one before, so the alert alone can't tell that this guess was checked
export const unlock = async (visitor: Page, password: string) => {
  await visitor.getByLabel("Album password").fill(password);
  const [response] = await Promise.all([
    visitor.waitForResponse((answer) => answer.request().method() === "POST"),
    visitor.getByRole("button", { name: "Open the album" }).click(),
  ]);
  return response;
};

// The same, on the screens that offer a field for another password
export const tryAnotherPassword = async (visitor: Page, password: string, submit: string) => {
  await visitor.getByLabel("Another password").fill(password);
  await Promise.all([
    visitor.waitForResponse((answer) => answer.request().method() === "POST"),
    visitor.getByRole("button", { name: submit }).click(),
  ]);
};

// From the page's own screen, and ends in its album
export const deleteOpenPage = async (page: Page) => {
  await page.getByRole("link", { name: "Edit page" }).click();
  await page.getByRole("link", { name: "Delete page" }).click();
  await page.getByRole("button", { name: "Delete page" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Pages" })).toBeVisible();
};

export const expectLocked = async (visitor: Page) => {
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("This album is private");
};

export const demoPhoto = (name: string) => path.resolve("demo/photos/life-with-fluffy", name);

// An album with a page of three photos, a page of words only, and an empty
// page, previewed as a visitor
export const openAlbumAsVisitor = async (page: Page) => {
  await assignOwnIpAddress(page);
  await signUpAndVerify(page, "Sheets");
  await createAlbum(page, "Life with Fluffy", "A grey cat and a lot of boxes.");
  await addPage(page, { title: "Box inspector" });
  await addPage(page, { title: "Before the photos", description: "Fluffy arrives in a basket." });
  await addPage(page, { title: "Naps" });
  await page.getByRole("link", { name: "Box inspector", exact: true }).click();
  await page
    .locator('input[type="file"]')
    .setInputFiles([1, 2, 3].map((n) => demoPhoto(`box-inspector-${n}.jpg`)));
  await expect(page.getByRole("status").filter({ hasText: "3 photos added." })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole("link", { name: "Preview as a visitor" }).click();
  await expect(page.getByText(/You're previewing what visitors will see/)).toBeVisible();
  await page.getByRole("link", { name: "Life with Fluffy" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Life with Fluffy" })).toBeVisible();
};

// The demo's page with two photos and two videos, as its owner
export const openTestVideos = async (page: Page) => {
  await assignOwnIpAddress(page);
  await signIn(page, demo.email, demo.password);
  await page.getByRole("link", { name: testVideoAlbum.title }).click();
  return openPageAndReadShortLink(page, "Balloon ride");
};

export const previewTestVideos = async (page: Page) => {
  await openTestVideos(page);
  await page.getByRole("link", { name: "Preview as a visitor" }).click();
  await expect(page.getByRole("complementary", { name: "Preview" })).toBeVisible();
};
