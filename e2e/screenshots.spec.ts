import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { testVideoAlbum } from "../src/content/test-videos";
import { openAlbumAsVisitor, previewTestVideos } from "./helpers";

// The parts of the design that are easy to break without any other test
// noticing: the notebook sheets, the photo corners and the viewer (ADR
// 0015). Only run on CI (see playwright.config.ts).

// Every image on screen has arrived, so a slow file can't change the picture
const imagesLoaded = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(() =>
        [...document.images].every((image) => image.loading === "lazy" || image.complete),
      ),
    )
    .toBe(true);

for (const colorScheme of ["light", "dark"] as const) {
  test(`sheets, a page and the viewer in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 1280, height: 900 });
    await openAlbumAsVisitor(page);

    const sheets = page.getByRole("region", { name: "Pages" });
    await imagesLoaded(page);
    await expect(sheets).toHaveScreenshot(`sheets-${colorScheme}.png`);

    await page.getByRole("link", { name: /Box inspector/ }).click();
    const article = page.getByRole("article");
    await expect(article.locator("img")).toHaveCount(3);
    await imagesLoaded(page);
    await expect(article).toHaveScreenshot(`page-${colorScheme}.png`);

    await page.getByRole("link", { name: /^Open photo 2 of 3/ }).click();
    await expect(page.getByRole("dialog").locator("img")).toHaveJSProperty("complete", true);
    await expect(page).toHaveScreenshot(`viewer-${colorScheme}.png`);
  });
}

test("sheets and a page on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAlbumAsVisitor(page);
  await imagesLoaded(page);
  await expect(page.getByRole("region", { name: "Pages" })).toHaveScreenshot("sheets-phone.png");
  await page.getByRole("link", { name: /Box inspector/ }).click();
  await imagesLoaded(page);
  await expect(page.getByRole("article")).toHaveScreenshot("page-phone.png");
});

// The film strip around videos (ADR 0022). The viewer is left out: every
// browser draws its own player controls.
for (const colorScheme of ["light", "dark"] as const) {
  test(`videos on a page and on sheets in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 1280, height: 900 });
    await previewTestVideos(page);
    await imagesLoaded(page);
    await expect(page.getByRole("article")).toHaveScreenshot(`videos-page-${colorScheme}.png`);
    await page.getByRole("link", { name: testVideoAlbum.title }).click();
    const sheets = page.getByRole("region", { name: "Pages" });
    await expect(sheets).toBeVisible();
    await imagesLoaded(page);
    await expect(sheets).toHaveScreenshot(`videos-sheets-${colorScheme}.png`);
  });
}

test("videos on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await previewTestVideos(page);
  await imagesLoaded(page);
  await expect(page.getByRole("article")).toHaveScreenshot("videos-page-phone.png");
  await page.getByRole("link", { name: testVideoAlbum.title }).click();
  const sheets = page.getByRole("region", { name: "Pages" });
  await expect(sheets).toBeVisible();
  await imagesLoaded(page);
  await expect(sheets).toHaveScreenshot("videos-sheets-phone.png");
});
