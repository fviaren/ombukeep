import { expect, test } from "@playwright/test";
import { demo } from "../src/content/demo";
import {
  addPage,
  createAlbum,
  expectNoAccessibilityViolations,
  openPageAndReadShortLink,
  signIn,
  signUpAndVerify,
  assignOwnIpAddress,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await assignOwnIpAddress(page);
});

test("a short link takes the owner to the page", async ({ page }) => {
  await signUpAndVerify(page, "Jun");
  await createAlbum(page, "Our garden");
  await addPage(page, { title: "First tomatoes", description: "A day to remember." });
  const { pageUrl, shortLink } = await openPageAndReadShortLink(page, "First tomatoes");

  // A temporary redirect, so browsers never cache where a printed code leads
  const response = await page.request.get(shortLink, { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(new URL(response.headers().location ?? "", shortLink).href).toBe(pageUrl);

  // A code typed from a sticker in capitals still works
  await page.goto(shortLink.replace(/[a-z0-9]{8}$/, (code) => code.toUpperCase()));
  await expect(page).toHaveURL(pageUrl);

  // Renaming the page doesn't change its link
  await page.getByRole("link", { name: "Edit page" }).click();
  await page.getByLabel("Title").fill("Tomatoes, at last");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tomatoes, at last" })).toBeVisible();
  await page.goto(shortLink);
  await expect(page.getByRole("heading", { level: 1, name: "Tomatoes, at last" })).toBeVisible();
});

test("everyone else learns only that the album is private", async ({ page }) => {
  const owner = await signUpAndVerify(page, "Kai");
  await createAlbum(page, "Secret recipes");
  await addPage(page, { title: "Grandpa's stew", description: "A day to remember." });
  const { pageUrl, shortLink } = await openPageAndReadShortLink(page, "Grandpa's stew");

  const expectPrivate = async () => {
    await page.goto(shortLink);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This album is private");
    await expect(page.getByText(/Secret recipes|Grandpa/)).toHaveCount(0);
    await expect(page).toHaveTitle("Private page · Ombukeep");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  };

  await page.context().clearCookies();
  await expectPrivate();

  await signIn(page, demo.email, demo.password);
  await expect(page.getByRole("heading", { name: "Your albums" })).toBeVisible();
  await expectPrivate();
  expect((await page.goto(pageUrl))?.status()).toBe(404);

  // Signed in to another account, the screen names it and offers a switch,
  // since signing in again would only lead back here
  await page.goto(shortLink);
  await expect(page.getByText(/You're signed in as Demo/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in to see the page" })).toHaveCount(0);
  await expectNoAccessibilityViolations(page);
  // Both sign-out buttons keep you on the screen, to sign in again there
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in to see the page" })).toBeVisible();
  await expect(page).toHaveURL(shortLink);
  await page.getByRole("link", { name: "Sign in to see the page" }).click();
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password").fill(owner.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(pageUrl);

  // The owner, signed out on another phone, signs in and comes back to the page
  await page.context().clearCookies();
  await page.goto(shortLink);
  await page.getByRole("link", { name: "Sign in to see the page" }).click();
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password").fill(owner.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(pageUrl);
});

test("a deleted page's link says it's gone, and unknown links don't exist", async ({ page }) => {
  await signUpAndVerify(page, "Lior");
  await createAlbum(page, "School years");
  await addPage(page, { title: "First day" });
  const { shortLink } = await openPageAndReadShortLink(page, "First day");

  await page.getByRole("link", { name: "Edit page" }).click();
  await page.getByRole("link", { name: "Delete page" }).click();
  await page.getByRole("button", { name: "Delete page" }).click();
  await expect(page).not.toHaveURL(/\/pages\//);
  await page.goto(shortLink);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "This page is no longer available",
  );

  for (const path of ["/p/bcdfbcdf", "/p/not-a-code"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
  }
});

test("a sign-in link can't send people to another site", async ({ page }) => {
  await page.goto("/sign-in?next=https://example.org/");
  await page.getByLabel("Email").fill(demo.email);
  await page.getByLabel("Password").fill(demo.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/albums$/);
});

test.describe("short link screens are accessible", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`page and private screens in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await signIn(page, demo.email, demo.password);
      await page.getByRole("link", { name: demo.albums[0].title }).click();
      const title = demo.albums[0].pages[1]?.title ?? "";
      const { shortLink } = await openPageAndReadShortLink(page, title);
      await expectNoAccessibilityViolations(page);

      await page.context().clearCookies();
      await page.goto(shortLink);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("This album is private");
      await expectNoAccessibilityViolations(page);
    });
  }
});
