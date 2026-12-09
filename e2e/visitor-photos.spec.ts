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
});

test.describe("the album's contents are accessible", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await openAlbumAsVisitor(page);
      await expectNoAccessibilityViolations(page);
    });
  }
});
