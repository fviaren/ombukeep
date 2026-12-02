import { expect, test } from "@playwright/test";
import { demo } from "../src/content/demo";
import { stickerLabelFor } from "../src/lib/sticker-label";
import {
  addPage,
  createAlbum,
  expectNoAccessibilityViolations,
  signIn,
  signUpAndVerify,
  useOwnIpAddress,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await useOwnIpAddress(page);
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
  await signUpAndVerify(page, "Noor");
  await createAlbum(page, "Thirteen moments");
  for (let index = 1; index <= 13; index++) {
    await addPage(page, { title: `Moment ${index}` });
  }
  await page.getByRole("link", { name: "Print QR stickers" }).click();
  await expect(page.getByText("13 stickers on 2 sheets.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sheet 2 of 2" })).toBeVisible();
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
