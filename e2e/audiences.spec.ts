import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import {
  addPage,
  alertOn,
  assignOwnIpAddress,
  createAlbum,
  deleteOpenPage,
  expectNoAccessibilityViolations,
  openPageAndReadShortLink,
  openVisitorPhone,
  signUpAndVerify,
  tryAnotherPassword,
  unlock,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await assignOwnIpAddress(page);
});

const wrongPassword = "That password isn't right. Check it and try again.";

const openSharing = async (page: Page, albumUrl: string) => {
  await page.goto(`${albumUrl}/sharing`);
  await expect(page.getByRole("heading", { level: 1, name: "Sharing" })).toBeVisible();
};

const addAudience = async (page: Page, name: string, password: string) => {
  await page.getByText("Add a group").click();
  const form = page.getByRole("region", { name: "Groups" });
  await form.getByLabel("Name").fill(name);
  await form.getByLabel("Password", { exact: true }).fill(password);
  await form.getByRole("button", { name: "Add group" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Group added." })).toBeVisible();
};

// An owner's album with a general password, a "Family" audience, and a
// page for each
const createAlbumWithAudiences = async (page: Page, name: string) => {
  await signUpAndVerify(page, name);
  await createAlbum(page, "Garden party", "Cake, lanterns and a bouncy castle.");
  const albumUrl = page.url();
  await openSharing(page, albumUrl);
  const everyone = page.getByRole("region", { name: "General password" });
  await everyone.getByLabel("Password").fill("lanterns in the garden");
  await everyone.getByRole("button", { name: "Set password" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Password saved." })).toBeVisible();
  await addAudience(page, "Family", "aunt rosa bakes the cake");

  await page.goto(albumUrl);
  await addPage(page, { title: "Lanterns", description: "A day to remember." });
  await addPage(page, {
    title: "The cousins",
    description: "A day to remember.",
    onlyFor: "Family",
  });
  await expect(page.getByText("Only for Family")).toBeVisible();
  const lanterns = await openPageAndReadShortLink(page, "Lanterns");
  await page.goto(albumUrl);
  const cousins = await openPageAndReadShortLink(page, "The cousins");
  await page.goto(albumUrl);
  return { albumUrl, lanterns: lanterns.shortLink, cousins: cousins.shortLink };
};

// The screen for a right password that doesn't open the scanned page. Never
// shows the page's title or the group's name.
const expectNotShared = async (visitor: Page) => {
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(
    "This page isn't shared with your password",
  );
  await expect(visitor.getByText(/The cousins|Family/)).toHaveCount(0);
  await expect(visitor).toHaveTitle("Private page · Ombukeep");
};

test("each audience sees its own pages, and one device can hold several", async ({
  page,
  browser,
}) => {
  // Many steps, each checking a slow password hash
  test.slow();
  const { albumUrl, lanterns, cousins } = await createAlbumWithAudiences(page, "Ines");

  const visitor = await openVisitorPhone(browser);
  await visitor.goto(lanterns);
  await unlock(visitor, "lanterns in the garden");
  await expect(visitor.getByRole("heading", { level: 1, name: "Lanterns" })).toBeVisible();
  await expect(visitor.getByRole("link", { name: /Next page/ })).toHaveCount(0);
  await visitor.getByRole("link", { name: "Garden party" }).click();
  await expect(visitor.getByRole("link", { name: "The cousins" })).toHaveCount(0);

  // The general password doesn't open the Family page. The screen says so,
  // without naming the page or the group (ADR 0024).
  await visitor.goto(cousins);
  await expectNotShared(visitor);
  await visitor.getByRole("link", { name: "See the album" }).click();
  await expect(visitor.getByRole("heading", { level: 1, name: "Garden party" })).toBeVisible();
  await expect(visitor.getByRole("link", { name: "The cousins" })).toHaveCount(0);
  await visitor.goto(cousins);
  await tryAnotherPassword(visitor, "not a password", "Open the page");
  await expect(alertOn(visitor)).toHaveText(wrongPassword);
  await tryAnotherPassword(visitor, "lanterns in the garden", "Open the page");
  await expect(alertOn(visitor)).toHaveText(
    "That password is right, but it doesn't open this page either.",
  );

  // The Family password adds the Family pages, and keeps the others
  await tryAnotherPassword(visitor, "aunt rosa bakes the cake", "Open the page");
  await expect(visitor.getByRole("heading", { level: 1, name: "The cousins" })).toBeVisible();
  await visitor.getByRole("link", { name: "Previous page: Lanterns" }).click();
  await expect(visitor.getByRole("heading", { level: 1, name: "Lanterns" })).toBeVisible();

  // Changing the Family password signs out only what it opened
  await openSharing(page, albumUrl);
  await page.getByText("Change “Family”").click();
  const family = page.getByRole("listitem").filter({ hasText: "Change “Family”" });
  await family.getByLabel("New password").fill("rosa bakes a new cake");
  await family.getByRole("button", { name: "Change password" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "The group's devices are signed out." }),
  ).toBeVisible();
  await visitor.goto(cousins);
  await expectNotShared(visitor);
  await visitor.goto(lanterns);
  await expect(visitor.getByRole("heading", { level: 1, name: "Lanterns" })).toBeVisible();
  await visitor.context().close();
});

test("deleting an audience hides its pages instead of opening them", async ({ page, browser }) => {
  test.slow();
  const { albumUrl, cousins } = await createAlbumWithAudiences(page, "Jun");

  await openSharing(page, albumUrl);
  await page.getByText("Change “Family”").click();
  await page.getByRole("button", { name: "Delete “Family”" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Group deleted." })).toBeVisible();
  await page.goto(albumUrl);
  await expect(page.getByText("Hidden from visitors")).toBeVisible();

  const visitor = await openVisitorPhone(browser);
  await visitor.goto(cousins);
  await unlock(visitor, "aunt rosa bakes the cake");
  await expect(alertOn(visitor)).toHaveText(wrongPassword);
  await unlock(visitor, "lanterns in the garden");
  await expectNotShared(visitor);
  await visitor.context().close();
});

test("members preview the album as each audience", async ({ page }) => {
  test.slow();
  const { albumUrl, cousins } = await createAlbumWithAudiences(page, "Kai");

  await page.getByRole("link", { name: "Preview as a visitor" }).click();
  await expect(page.getByText(/seeing what visitors see with the general password/)).toBeVisible();
  await expect(page.getByRole("link", { name: "The cousins" })).toHaveCount(0);
  await expectNoAccessibilityViolations(page);

  await page.getByLabel("Preview as").selectOption("Family");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByText(/“Family” password/)).toBeVisible();
  await page.getByRole("link", { name: "The cousins" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "The cousins" })).toBeVisible();

  await page.goto(`${cousins}?preview=1`);
  await expect(page.getByRole("heading", { level: 1, name: "Hidden page" })).toBeVisible();
  await expectNoAccessibilityViolations(page);
  await page.goto(albumUrl);
});

test.describe("audience screens are accessible", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`in ${colorScheme} mode`, async ({ page, browser }) => {
      test.slow();
      await page.emulateMedia({ colorScheme });
      const { albumUrl, cousins } = await createAlbumWithAudiences(page, "Lea");
      await expectNoAccessibilityViolations(page);
      await openSharing(page, albumUrl);
      await page.getByText("Change “Family”").click();
      await page.getByText("Add a group").click();
      await expectNoAccessibilityViolations(page);
      await page.getByRole("link", { name: "Garden party" }).click();
      await page.getByRole("link", { name: "Add page" }).click();
      await page.getByLabel("Only certain groups").check();
      await expectNoAccessibilityViolations(page);

      const visitor = await openVisitorPhone(browser);
      await visitor.emulateMedia({ colorScheme });
      await visitor.goto(cousins);
      await unlock(visitor, "lanterns in the garden");
      await expectNotShared(visitor);
      await expectNoAccessibilityViolations(visitor);
      await visitor.context().close();
    });
  }
});

test("a right password that opens nothing says so, and accepts another", async ({
  page,
  browser,
}) => {
  test.slow();
  const { albumUrl, lanterns, cousins } = await createAlbumWithAudiences(page, "Mia");
  await page.getByRole("link", { name: "Lanterns", exact: true }).click();
  await deleteOpenPage(page);
  await expect(page).toHaveURL(albumUrl);

  // Only the Family page is left, and the general password doesn't open it
  const visitor = await openVisitorPhone(browser);
  await visitor.goto(cousins);
  await unlock(visitor, "lanterns in the garden");
  await expectNotShared(visitor);
  await expect(visitor.getByText("No other pages are shared")).toBeVisible();
  await expect(visitor.getByRole("link", { name: "See the album" })).toHaveCount(0);

  // The deleted page's code says the same, also on the album's own address
  for (const link of [lanterns, `${lanterns}/album`]) {
    await visitor.goto(link);
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("This page was deleted");
    await expect(visitor.getByText("No other pages are shared")).toBeVisible();
    await expect(visitor.getByText(/The cousins|Family|Lanterns|Garden party/)).toHaveCount(0);
  }
  for (const colorScheme of ["light", "dark"] as const) {
    await visitor.emulateMedia({ colorScheme });
    await expectNoAccessibilityViolations(visitor);
  }
  await tryAnotherPassword(visitor, "lanterns in the garden", "Open the album");
  await expect(alertOn(visitor)).toHaveText(
    "That password is right, but it doesn't open any other pages either.",
  );
  await tryAnotherPassword(visitor, "aunt rosa bakes the cake", "Open the album");
  await expect(visitor.getByRole("heading", { level: 1, name: "Garden party" })).toBeVisible();
  await expect(visitor.getByRole("link", { name: "The cousins" })).toBeVisible();
  await visitor.context().close();
});
