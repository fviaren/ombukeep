import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { demo } from "../src/content/demo";
import {
  addPage,
  alertOn,
  assignOwnIpAddress,
  createAlbum,
  expectLocked,
  expectNoAccessibilityViolations,
  openPageAndReadShortLink,
  openVisitorPhone,
  signIn,
  signUpAndVerify,
  unlock,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await assignOwnIpAddress(page);
});

const wrongPassword = "That password isn't right. Check it and try again.";

// From the album screen
const setPassword = async (page: Page, password: string) => {
  await page
    .getByRole("link", { name: /^(Set a password|Manage sharing)$/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Sharing" })).toBeVisible();
  const everyone = page.getByRole("region", { name: "Password for everyone" });
  await everyone.getByLabel(/^(New password|Password)$/).fill(password);
  await everyone.getByRole("button", { name: /^(Set|Change) password$/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Password saved." })).toBeVisible();
};

// An owner with a two-page album, and the short link of its first page
const createSharedAlbum = async (page: Page, name: string, password: string | null) => {
  await signUpAndVerify(page, name);
  await createAlbum(page, "Summer camp", "Five days by the lake.");
  await addPage(page, { title: "Canoes", description: "A day to remember." });
  await addPage(page, { title: "Campfire", description: "A day to remember." });
  const albumUrl = page.url();
  if (password) await setPassword(page, password);
  await page.goto(albumUrl);
  const { pageUrl, shortLink } = await openPageAndReadShortLink(page, "Canoes");
  return { albumUrl, pageUrl, shortLink };
};

test("a visitor with the password sees the album, and the device remembers it", async ({
  page,
  browser,
}) => {
  // Many steps, each checking a slow password hash
  test.slow();
  const { albumUrl, pageUrl, shortLink } = await createSharedAlbum(page, "Ama", "lake days 2026");

  const visitor = await openVisitorPhone(browser);
  await visitor.goto(shortLink);
  await expectLocked(visitor);
  await expect(visitor.getByText(/Summer camp|Canoes/)).toHaveCount(0);

  await unlock(visitor, "wrong words");
  await expect(alertOn(visitor)).toHaveText(wrongPassword);
  await expect(visitor.getByText(/Summer camp|Canoes/)).toHaveCount(0);

  // Spaces a phone keyboard adds don't matter
  const unlocked = await unlock(visitor, "lake days 2026 ");
  await expect(visitor.getByRole("heading", { level: 1, name: "Canoes" })).toBeVisible();
  await expect(visitor).toHaveURL(shortLink);

  await visitor.getByRole("link", { name: "Next page: Campfire" }).click();
  await expect(visitor.getByRole("heading", { level: 1, name: "Campfire" })).toBeVisible();
  await visitor.getByRole("link", { name: "Summer camp" }).click();
  await expect(visitor.getByRole("heading", { level: 1, name: "Summer camp" })).toBeVisible();
  await expect(visitor.getByText("Five days by the lake.")).toBeVisible();
  await visitor.getByRole("link", { name: "Canoes" }).click();
  await expect(visitor.getByRole("heading", { level: 1, name: "Canoes" })).toBeVisible();

  // Access is a cookie scripts can't read, kept for about a year. Checked as
  // the server sends it: WebKit on Windows doesn't report SameSite.
  const cookie = (await unlocked.headerValue("set-cookie")) ?? "";
  expect(cookie).toMatch(/^album-access-[0-9a-f-]{36}=[\w-]{43};/);
  expect(cookie).toMatch(/; HttpOnly/i);
  expect(cookie).toMatch(/; SameSite=lax/i);
  const expires = new Date(/; Expires=([^;]+)/i.exec(cookie)?.[1] ?? 0).getTime();
  expect((expires - Date.now()) / (24 * 60 * 60 * 1000)).toBeGreaterThan(364);

  // Scanning again later needs no password
  const later = await visitor.context().newPage();
  await later.goto(shortLink);
  await expect(later.getByRole("heading", { level: 1, name: "Canoes" })).toBeVisible();

  // Opening the album isn't the same as editing it
  for (const ownerScreen of [albumUrl, pageUrl, `${albumUrl}/sharing`]) {
    await visitor.goto(ownerScreen);
    await expect(visitor).toHaveURL(/\/sign-in$/);
  }

  await page.goto(albumUrl);
  await expect(page.getByText("1 device has opened it.")).toBeVisible();
  await visitor.context().close();
});

test("visitors don't see a page until it has photos or words", async ({ page, browser }) => {
  const { albumUrl } = await createSharedAlbum(page, "Kofi", "lake days 2026");
  await page.goto(albumUrl);
  await addPage(page, { title: "Fishing" });
  await expect(page.getByText("No photos or videos yet · Hidden from visitors")).toBeVisible();
  const { shortLink: fishingLink } = await openPageAndReadShortLink(page, "Fishing");

  const visitor = await openVisitorPhone(browser);
  await visitor.goto(fishingLink);
  await unlock(visitor, "lake days 2026");
  // Its own sticker says so, but it's nowhere else
  await expect(
    visitor.getByRole("heading", { level: 1, name: "Nothing on this page yet" }),
  ).toBeVisible();
  await visitor.getByRole("link", { name: "See the rest of the album" }).click();
  await expect(visitor.getByRole("heading", { level: 1, name: "Summer camp" })).toBeVisible();
  await expect(visitor.getByRole("link", { name: "Fishing" })).toHaveCount(0);
  await visitor.getByRole("link", { name: "Campfire" }).click();
  await expect(visitor.getByRole("link", { name: /Next page/ })).toHaveCount(0);
  await visitor.context().close();
});

test("the owner signs everyone out, and changes or removes the password", async ({
  page,
  browser,
}) => {
  // Many steps, each checking a slow password hash
  test.slow();
  const { albumUrl, shortLink } = await createSharedAlbum(page, "Bea", "first password");
  const visitor = await openVisitorPhone(browser);
  await visitor.goto(shortLink);
  await unlock(visitor, "first password");
  await expect(visitor.getByRole("heading", { level: 1, name: "Canoes" })).toBeVisible();

  await page.goto(`${albumUrl}/sharing`);
  await page.getByRole("button", { name: "Sign out all visitors" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "All visitors are signed out" }),
  ).toBeVisible();
  await visitor.reload();
  await expectLocked(visitor);

  // A new password locks out everyone who used the old one
  await unlock(visitor, "first password");
  await expect(visitor.getByRole("heading", { level: 1, name: "Canoes" })).toBeVisible();
  await page.goto(albumUrl);
  await setPassword(page, "second password");
  await visitor.reload();
  await expectLocked(visitor);
  await unlock(visitor, "first password");
  await expect(alertOn(visitor)).toHaveText(wrongPassword);
  await unlock(visitor, "second password");
  await expect(visitor.getByRole("heading", { level: 1, name: "Canoes" })).toBeVisible();

  // Without a password, nobody but the owner gets in
  await page.getByText("Remove the password for everyone").click();
  await page.getByRole("button", { name: "Remove password" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Password for everyone removed." }),
  ).toBeVisible();
  await visitor.reload();
  await expectLocked(visitor);
  await unlock(visitor, "second password");
  await expect(alertOn(visitor)).toHaveText(wrongPassword);
  await page.goto(albumUrl);
  await expect(page.getByText(/^Only the album's members can open it/)).toBeVisible();
  await visitor.context().close();
});

test("a visitor can make a borrowed phone forget the album", async ({ page, browser }) => {
  const { albumUrl, shortLink } = await createSharedAlbum(page, "Cleo", "borrowed phone");
  const visitor = await openVisitorPhone(browser);
  await visitor.goto(shortLink);
  await unlock(visitor, "borrowed phone");
  await visitor.getByRole("button", { name: "Forget this album on this device" }).click();
  await expectLocked(visitor);
  expect(
    (await visitor.context().cookies()).filter((cookie) => cookie.name.startsWith("album-access-")),
  ).toEqual([]);

  await page.goto(albumUrl);
  await expect(page.getByText("No devices have opened it yet.")).toBeVisible();
  await visitor.context().close();
});

test("guessing the password is limited", async ({ page, browser }) => {
  // Many steps, each checking a slow password hash
  test.slow();
  const { shortLink } = await createSharedAlbum(page, "Dov", "patience pays");
  const guesser = await openVisitorPhone(browser);
  await guesser.goto(shortLink);
  for (let guess = 1; guess <= 10; guess++) {
    await unlock(guesser, `guess number ${guess}`);
    await expect(alertOn(guesser)).toHaveText(wrongPassword);
  }
  // Even the right password waits now
  await unlock(guesser, "patience pays");
  await expect(alertOn(guesser)).toHaveText(
    "Too many wrong passwords were tried. Wait a while and try again.",
  );
  await expectLocked(guesser);

  // Someone else, somewhere else, isn't locked out
  const visitor = await openVisitorPhone(browser);
  await visitor.goto(shortLink);
  await unlock(visitor, "patience pays");
  await expect(visitor.getByRole("heading", { level: 1, name: "Canoes" })).toBeVisible();
  await guesser.context().close();
  await visitor.context().close();
});

test("an album without a password answers like any wrong password", async ({ page, browser }) => {
  const { shortLink } = await createSharedAlbum(page, "Eli", null);
  const visitor = await openVisitorPhone(browser);
  await visitor.goto(shortLink);
  await expectLocked(visitor);
  await unlock(visitor, "anything at all");
  await expect(alertOn(visitor)).toHaveText(wrongPassword);
  await visitor.context().close();
});

test("the owner previews what visitors see", async ({ page }) => {
  const { albumUrl, pageUrl } = await createSharedAlbum(page, "Fen", null);

  await page.getByRole("link", { name: "Preview as a visitor" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Canoes" })).toBeVisible();
  await expect(
    page.getByText(/Nobody outside the album's members can open it until an owner sets a password/),
  ).toContainText("previewing");
  await expect(page.getByRole("link", { name: "Edit page" })).toHaveCount(0);
  await page.getByRole("link", { name: "Next page: Campfire" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Campfire" })).toBeVisible();
  await expect(page.getByText(/previewing/)).toBeVisible();
  await page.goBack();
  await page.getByRole("link", { name: "Back to editing" }).click();
  await expect(page).toHaveURL(pageUrl);

  await page.goto(albumUrl);
  await page.getByRole("link", { name: "Preview as a visitor" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Summer camp" })).toBeVisible();
  await page.getByRole("link", { name: "Back to editing" }).click();
  await expect(page).toHaveURL(albumUrl);
});

test.describe("sharing and visitor screens are accessible", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`in ${colorScheme} mode`, async ({ page, browser }) => {
      const album = demo.albums[0];
      await page.emulateMedia({ colorScheme });
      await signIn(page, demo.email, demo.password);
      await page.getByRole("link", { name: album.title }).click();
      const { shortLink } = await openPageAndReadShortLink(page, album.pages[1]?.title ?? "");
      await page.getByRole("link", { name: album.title }).click();
      await page.getByRole("link", { name: "Manage sharing" }).click();
      await page.getByRole("button", { name: "Change password" }).click();
      await expect(page.getByText("Use at least 8 characters.")).toBeVisible();
      await expectNoAccessibilityViolations(page);

      const visitor = await openVisitorPhone(browser);
      await visitor.emulateMedia({ colorScheme });
      await visitor.goto(shortLink);
      await unlock(visitor, "not the password");
      await expect(alertOn(visitor)).toBeVisible();
      await expectNoAccessibilityViolations(visitor);

      await unlock(visitor, album.visitorPassword ?? "");
      await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(
        album.pages[1]?.title ?? "",
      );
      await expectNoAccessibilityViolations(visitor);
      await visitor.getByRole("link", { name: album.title }).click();
      await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(album.title);
      await expectNoAccessibilityViolations(visitor);

      await page.goto(`${shortLink}?preview=1`);
      await expect(page.getByText(/seeing what visitors see/)).toBeVisible();
      await expectNoAccessibilityViolations(page);
      await visitor.context().close();
    });
  }
});
