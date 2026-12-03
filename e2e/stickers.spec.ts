import { expect, test } from "@playwright/test";
import { demo } from "../src/content/demo";
import { stickerLabelFor } from "../src/lib/sticker-label";
import {
  addPage,
  createAlbum,
  expectNoAccessibilityViolations,
  signIn,
  signUpAndVerify,
  assignOwnIpAddress,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await assignOwnIpAddress(page);
});

const longTitle = "The night we watched the stars from the deck until sunrise";

test("an owner prints a sheet of labelled stickers", async ({ page }) => {
  await signUpAndVerify(page, "Mara");
  await createAlbum(page, "Island hopping");
  await addPage(page, { title: "Ferry" });
  await addPage(page, { title: longTitle });

  await page.getByRole("link", { name: "Edit “Ferry”" }).click();
  await page.getByLabel("Sticker label (optional)").fill("On board!");
  await page.getByRole("button", { name: "Save changes" }).click();

  // The page screen shows the same code that gets printed
  await page.getByRole("link", { name: "Ferry", exact: true }).click();
  await expect(page.getByText("On board!")).toBeVisible();
  const shortLink = await page.getByText(/\/p\/[a-z0-9]{8}$/).textContent();
  await expect(page.getByRole("img", { name: `QR code linking to ${shortLink}` })).toBeVisible();
  await page.getByRole("link", { name: "Island hopping" }).click();

  await page.getByRole("link", { name: "Print QR stickers" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Print QR stickers");
  // Codes printed before sharing is set up would open for nobody
  const sharingNote = page.getByRole("complementary", { name: "Sharing" });
  await expect(sharingNote).toContainText("Nobody else can open these codes yet.");
  await expect(sharingNote.getByRole("link", { name: "Set a password" })).toHaveAttribute(
    "href",
    /\/sharing$/,
  );
  const stickers = page.getByRole("region", { name: /^Sheet/ }).getByRole("listitem");
  await expect(stickers).toHaveText([
    "On board!",
    stickerLabelFor({ title: longTitle, stickerLabel: null }),
  ]);
  await expect(page.getByRole("img", { name: `QR code linking to ${shortLink}` })).toBeVisible();
  await expect(page.getByText("2 stickers on 1 sheet.")).toBeVisible();

  await page.getByLabel(/US Letter/).check();
  await page.getByLabel(/Small/).check();
  await page.getByLabel("Add the album title under each label").check();
  await page.getByRole("checkbox", { name: longTitle }).uncheck();
  await page.getByRole("button", { name: "Update preview" }).click();

  await expect(page).toHaveURL(/paper=letter/);
  await expect(stickers).toHaveText(["On board!Island hopping"]);
  await expect(page.getByLabel(/Small/)).toBeChecked();
  await expect(page.getByRole("checkbox", { name: longTitle })).not.toBeChecked();

  // On paper, only the stickers are printed
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("banner")).toBeHidden();
  await expect(page.getByRole("button", { name: "Update preview" })).toBeHidden();
  await expect(sharingNote).toBeHidden();
  await expect(page.getByRole("heading", { name: "Sheet 1 of 1" })).toBeHidden();
  await expect(stickers).toHaveCount(1);
  await expect(stickers.first()).toBeVisible();
  await page.emulateMedia({ media: "screen" });

  await page.getByRole("checkbox", { name: "Ferry" }).uncheck();
  await page.getByRole("button", { name: "Update preview" }).click();
  await expect(page.getByText("Choose at least one page to print.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Print stickers" })).toHaveCount(0);
});

test("a long album starts a new sheet when one is full", async ({ page }) => {
  // Adding 13 pages through the form takes a while on a busy machine
  test.slow();
  await signUpAndVerify(page, "Noor");
  await createAlbum(page, "Thirteen moments");
  for (let index = 1; index <= 13; index++) {
    await addPage(page, { title: `Moment ${index}` });
  }
  await page.getByRole("link", { name: "Print QR stickers" }).click();
  await expect(page.getByText("13 stickers on 2 sheets.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sheet 2 of 2" })).toBeVisible();
});

test("the preview shows each sheet as paper and keeps its place", async ({ page }) => {
  await signIn(page, demo.email, demo.password);
  await page.getByRole("link", { name: demo.albums[0].title }).click();
  await page.getByRole("link", { name: "Print QR stickers" }).click();

  // Real size where it fits: 21 × 29.7 cm at 96 pixels per inch
  const paper = page.getByRole("region", { name: "Sheet 1 of 1" }).locator("[data-paper]");
  const cm = 96 / 2.54;
  const a4 = await paper.boundingBox();
  expect(a4?.width).toBeCloseTo(21 * cm, 0);
  expect(a4?.height).toBeCloseTo(29.7 * cm, 0);

  // Updating the preview leaves the options where they were on screen
  const update = page.getByRole("button", { name: "Update preview" });
  await page.getByLabel(/US Letter/).check();
  await update.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  await update.click();
  await expect(page).toHaveURL(/paper=letter/);
  await expect(paper).toHaveAttribute("data-paper", "letter");
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  const letter = await paper.boundingBox();
  expect(letter?.width).toBeCloseTo(21.59 * cm, 0);
  expect(letter?.height).toBeCloseTo(27.94 * cm, 0);

  // Scaled down to fit a phone, with the paper's proportions
  await page.setViewportSize({ width: 375, height: 812 });
  const small = await paper.boundingBox();
  expect(small?.width).toBeLessThan(375);
  expect((small?.height ?? 0) / (small?.width ?? 1)).toBeCloseTo(27.94 / 21.59, 2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test.describe("the sticker sheet is accessible", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await signIn(page, demo.email, demo.password);
      await page.getByRole("link", { name: demo.albums[0].title }).click();
      await page.getByRole("link", { name: "Print QR stickers" }).click();
      await page.getByLabel("Add the album title under each label").check();
      await page.getByRole("button", { name: "Update preview" }).click();
      await expect(page.getByText(demo.albums[0].title).first()).toBeVisible();
      await expectNoAccessibilityViolations(page);
    });
  }
});
