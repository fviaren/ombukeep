import { expect, test } from "@playwright/test";
import { expectNoAccessibilityViolations, openAlbumAsVisitor } from "./helpers";

test("the album's contents show each page as a sheet", async ({ page }) => {
  await openAlbumAsVisitor(page);
  await expect(page.getByText("Album · 2 pages")).toBeVisible();

  const sheets = page
    .getByRole("list")
    .filter({ has: page.getByRole("link", { name: /^Page 1/ }) });
  const links = sheets.getByRole("link");
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveAccessibleName(/^Page 1 ?, 3 photos ?, Box inspector$/);
  await expect(links.nth(1)).toHaveAccessibleName(
    /^Page 2 ?, No photos or videos yet ?, Before the photos$/,
  );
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
  await expect(page.getByText("No photos or videos on this page yet")).toBeVisible();
});

test("a row with fewer sheets is centred", async ({ page }) => {
  await openAlbumAsVisitor(page);
  const list = page.getByRole("region", { name: "Pages" });
  const sheets = list.getByRole("listitem");
  await expect(sheets).toHaveCount(2);

  const expectCentred = async () => {
    const row = await list.boundingBox();
    const first = await sheets.first().boundingBox();
    const last = await sheets.last().boundingBox();
    if (!row || !first || !last) throw new Error("The sheets aren't showing");
    const before = first.x - row.x;
    const after = row.x + row.width - (last.x + last.width);
    expect(before).toBeGreaterThan(50);
    // The spiral takes a little more room on the left
    expect(Math.abs(before - after)).toBeLessThan(10);
  };

  // Two sheets where three fit, then one on its own
  await expectCentred();
  await sheets.last().evaluate((sheet) => sheet.remove());
  await expectCentred();
});

test("page links keep their places on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openAlbumAsVisitor(page);
  await page.getByRole("link", { name: /Box inspector/ }).click();

  const nav = page.getByRole("navigation", { name: "Pages" });
  const distanceFromCentre = async (text: string) => {
    const row = await nav.boundingBox();
    const position = await nav.getByText(text).boundingBox();
    if (!row || !position) throw new Error("The page links aren't showing");
    return Math.abs(row.x + row.width / 2 - (position.x + position.width / 2));
  };

  // Only Next on the first page, only Previous on the last
  await expect(nav.getByRole("link", { name: /Previous page/ })).toHaveCount(0);
  expect(await distanceFromCentre("1 of 2")).toBeLessThan(1);
  await nav.getByRole("link", { name: "Next page: Before the photos" }).click();
  await expect(nav.getByRole("link", { name: "Previous page: Box inspector" })).toBeVisible();
  await expect(nav.getByRole("link", { name: /Next page/ })).toHaveCount(0);
  expect(await distanceFromCentre("2 of 2")).toBeLessThan(1);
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
