import path from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import {
  addPage,
  assignOwnIpAddress,
  createAlbum,
  expectNoAccessibilityViolations,
  signUpAndVerify,
} from "./helpers";

const demoPhoto = (name: string) => path.resolve("demo/photos/life-with-fluffy", name);

// An album with a page of three photos, a page of words only, and an empty
// page, previewed as a visitor
const openAlbumAsVisitor = async (page: Page) => {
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

test("the album's contents show each page as a sheet", async ({ page }) => {
  await openAlbumAsVisitor(page);
  await expect(page.getByText("Album · 2 pages")).toBeVisible();

  const sheets = page
    .getByRole("list")
    .filter({ has: page.getByRole("link", { name: /^Page 1/ }) });
  const links = sheets.getByRole("link");
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveAccessibleName(/^Page 1 ?, 3 photos ?, Box inspector$/);
  await expect(links.nth(1)).toHaveAccessibleName(/^Page 2 ?, Before the photos$/);
  // The empty page isn't there at all
  await expect(page.getByRole("link", { name: /Naps/ })).toHaveCount(0);
  await expect(links.first().locator("img").first()).toBeVisible();

  await sheets.getByRole("link", { name: /Box inspector/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Box inspector" })).toBeVisible();
  await expect(page.getByText("1 of 2")).toBeVisible();
  await expect(page.getByText("3 photos")).toBeVisible();
  await expect(page.getByRole("region", { name: "Photos" }).locator("img")).toHaveCount(3);
  await page.getByRole("link", { name: "Next page: Before the photos" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Before the photos" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Photos" })).toHaveCount(0);
});

test("photos open full screen, one after another", async ({ page }) => {
  await openAlbumAsVisitor(page);
  await page.getByRole("link", { name: /Box inspector/ }).click();
  const opener = page.getByRole("link", { name: /^Open photo 1 of 3/ });
  await opener.click();

  const viewer = page.getByRole("dialog");
  await expect(viewer).toHaveAccessibleName("Photo 1 of 3, Box inspector");
  await expect(viewer.getByRole("button", { name: "Close" })).toBeFocused();
  await expect(viewer.getByRole("button", { name: "Previous photo" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );

  await page.keyboard.press("ArrowRight");
  await expect(viewer).toHaveAccessibleName("Photo 2 of 3, Box inspector");
  await viewer.getByRole("button", { name: "Next photo" }).click();
  await expect(viewer).toHaveAccessibleName("Photo 3 of 3, Box inspector");
  await expect(viewer.getByRole("button", { name: "Next photo" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await expectNoAccessibilityViolations(page);

  // Escape closes it, back on the photo that opened it
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  await expect(opener).toBeFocused();
});

test("a photo whose link has expired asks for fresh links", async ({ page }) => {
  // The storage turns the first medium-size photo away, as it would once its
  // link expired. Set up first, so no browser cache answers instead.
  let turnedAway = false;
  await page.route(/\/medium\.jpg/, async (route) => {
    // Uploads go through too; only viewing is turned away
    if (turnedAway || route.request().method() !== "GET") return route.continue();
    turnedAway = true;
    return route.fulfill({ status: 403, body: "" });
  });
  const refresh = page.waitForRequest((request) => turnedAway && request.headers()["rsc"] === "1");
  await openAlbumAsVisitor(page);
  expect(turnedAway).toBe(true);
  await refresh;
});

test.describe("the album's contents and a page are accessible", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await openAlbumAsVisitor(page);
      await expectNoAccessibilityViolations(page);
      await page.getByRole("link", { name: /Box inspector/ }).click();
      await expect(page.getByRole("region", { name: "Photos" }).locator("img")).toHaveCount(3);
      await expectNoAccessibilityViolations(page);
    });
  }
});
