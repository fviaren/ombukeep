import { readFileSync } from "node:fs";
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

// Browsers may put a space before a comma between the tile's pills
const tileName = (name: string) => new RegExp(`^${name.replaceAll(",", " ?,")}$`);

const tile = (page: Page, name: string | RegExp) =>
  page
    .getByRole("list", { name: "Photos on Box inspector" })
    .getByRole("link", { name: typeof name === "string" ? tileName(name) : name });

test.describe("adding photos", () => {
  test.beforeEach(async ({ page }) => {
    await assignOwnIpAddress(page);
    await signUpAndVerify(page, "Uploader");
    await createAlbum(page, "Life with Fluffy");
    await addPage(page, { title: "Box inspector" });
    await page.getByRole("link", { name: "Box inspector", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Box inspector" })).toBeVisible();
  });

  test("uploads picked photos and shows them on the page", async ({ page }) => {
    await expect(page.getByText("No photos or videos on this page yet.")).toBeVisible();
    await page
      .locator('input[type="file"]')
      .setInputFiles([demoPhoto("box-inspector-1.jpg"), demoPhoto("box-inspector-2.jpg")]);

    await expect(page.getByRole("status").filter({ hasText: "2 photos added." })).toBeVisible({
      timeout: 30_000,
    });
    const grid = page.getByRole("list", { name: "Photos on Box inspector" });
    await expect(grid.getByRole("link", { name: /^Photo \d of 2, / })).toHaveCount(2);
    await expect(
      grid.getByRole("link", { name: tileName("Photo 1 of 2, Cover, No description") }),
    ).toBeVisible();
    await expect(page.getByText("2 photos · 2 have no description")).toBeVisible();
    // The images load through their signed links
    await expect
      .poll(() =>
        grid
          .locator("img")
          .first()
          .evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(0);
    await expectNoAccessibilityViolations(page);
  });

  test("names the files it leaves out, every time, until dismissed", async ({ page }) => {
    const notes = { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not a photo") };
    const message = page.getByRole("main").getByRole("alert");
    const input = page.locator('input[type="file"]');

    await input.setInputFiles([
      notes,
      {
        name: "box-inspector-3.jpg",
        mimeType: "image/jpeg",
        buffer: readFileSync(demoPhoto("box-inspector-3.jpg")),
      },
    ]);
    await expect(message).toHaveText(
      "notes.txt was left out: only videos and JPEG, PNG or WebP photos can be added.",
    );
    await expect(page.getByRole("status").filter({ hasText: "1 photo added." })).toBeVisible({
      timeout: 30_000,
    });

    await page.getByRole("button", { name: "Dismiss" }).click();
    await expect(message).toHaveCount(0);

    // The same wrong file again shows the message again
    await input.setInputFiles([notes]);
    await expect(message).toHaveText(/^notes\.txt was left out/);
  });

  test("never sends a file's name to the server", async ({ page }) => {
    const privateName = "grandmas-90th-birthday-at-the-lake.jpg";
    const sent: string[] = [];
    page.on("request", (request) => {
      sent.push(request.url(), request.postData() ?? "");
    });

    await page.locator('input[type="file"]').setInputFiles({
      name: privateName,
      mimeType: "image/jpeg",
      buffer: readFileSync(demoPhoto("box-inspector-5.jpg")),
    });
    // Shown to the person who picked it
    await expect(page.getByRole("region", { name: "Photos and videos being added" })).toContainText(
      privateName,
    );
    await expect(page.getByRole("status").filter({ hasText: "1 photo added." })).toBeVisible({
      timeout: 30_000,
    });

    expect(sent.some((text) => text.includes("grandmas"))).toBe(false);
    await page.reload();
    await expect(page.getByText(privateName)).toHaveCount(0);
  });

  test("never serves a file without a valid signed link", async ({ page }) => {
    await page.locator('input[type="file"]').setInputFiles(demoPhoto("box-inspector-4.jpg"));
    const photo = page.getByRole("list", { name: "Photos on Box inspector" }).locator("img");
    await expect(photo).toBeVisible({ timeout: 30_000 });
    const src = await photo.getAttribute("src");
    if (!src) throw new Error("No image link");

    const signed = new URL(src, page.url());
    expect((await page.request.get(signed.toString())).status()).toBe(200);
    const unsigned = new URL(signed.pathname, page.url());
    expect((await page.request.get(unsigned.toString())).status()).toBe(403);
    const tampered = new URL(signed);
    tampered.searchParams.set("expires", String(Number(signed.searchParams.get("expires")) + 3600));
    expect((await page.request.get(tampered.toString())).status()).toBe(403);
  });
});

const uploadPhotos = async (page: Page, count: number) => {
  // Picked in reverse, to show the page sorts them by name
  const names = Array.from({ length: count }, (_, index) => `box-inspector-${count - index}.jpg`);
  await page.locator('input[type="file"]').setInputFiles(names.map(demoPhoto));
  await expect(page.getByRole("status").filter({ hasText: `${count} photos added.` })).toBeVisible({
    timeout: 30_000,
  });
};

const description = (page: Page) => page.getByLabel("Description for screen readers");

test.describe("editing photos", () => {
  test.beforeEach(async ({ page }) => {
    await assignOwnIpAddress(page);
    await signUpAndVerify(page, "Editor");
    await createAlbum(page, "Life with Fluffy");
    await addPage(page, { title: "Box inspector" });
    await page.getByRole("link", { name: "Box inspector", exact: true }).click();
    await uploadPhotos(page, 3);
  });

  test("saves a photo's description, caption and date", async ({ page }) => {
    await tile(page, /^Photo 1/).click();
    await expect(page.getByRole("heading", { level: 2, name: "Photo 1 of 3" })).toBeVisible();
    await expect(tile(page, /^Photo 1/)).toHaveAttribute("aria-current", "true");

    await description(page).fill("A grey cat sitting in a cardboard box");
    await page.getByLabel("Caption").fill("The box passed inspection");
    await page.getByLabel("Date").fill("2026-03-14");
    await expect(page.getByText("Unsaved changes · Previous and Next save too")).toBeVisible();
    await page.getByRole("button", { name: "Save", exact: true }).click();

    const saved = page
      .locator("[data-photo-panel]")
      .getByRole("status")
      .filter({ hasText: "Saved." });
    await expect(saved).toBeVisible();
    // Saving stays put: no reload, nothing added to the address
    expect(new URL(page.url()).search).toBe("");
    await page.getByRole("button", { name: "Dismiss" }).click();
    await expect(saved).toHaveCount(0);
    await expect(
      page.getByRole("img", { name: "A grey cat sitting in a cardboard box" }),
    ).toBeVisible();
    await expect(tile(page, "Photo 1 of 3, Cover")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Caption")).toHaveValue("The box passed inspection");
    await expect(page.getByLabel("Date")).toHaveValue("2026-03-14");
  });

  test("adds photos in file name order, however they were picked", async ({ page }) => {
    // box-inspector-1 is landscape, 2 and 3 are portrait of slightly
    // different widths; they were picked as 3, 2, 1
    const widths = ["1040", "782", "780"];
    for (const [index, width] of widths.entries()) {
      await tile(page, new RegExp(`^Photo ${index + 1} of 3`)).click();
      await expect(
        page.getByRole("heading", { level: 2, name: `Photo ${index + 1} of 3` }),
      ).toBeVisible();
      await expect(page.locator("[data-photo-panel] img")).toHaveAttribute("width", width);
    }
  });

  test("still asks on its own screen without the dialog", async ({ page }) => {
    await tile(page, /^Photo 2/).click();
    const href = await page.getByRole("link", { name: "Delete photo" }).getAttribute("href");
    await page.goto(href ?? "");
    await expect(page.getByRole("heading", { name: "Delete photo 2?" })).toBeVisible();
    await page.getByRole("button", { name: "Delete photo" }).click();
    await expect(tile(page, /^Photo \d of 2/)).toHaveCount(2);
  });

  test("clears the list of added photos in one go", async ({ page }) => {
    const list = page.getByRole("region", { name: "Photos and videos being added" });
    await expect(list.getByRole("listitem")).toHaveCount(3);
    await page.getByRole("button", { name: "Clear list" }).click();
    await expect(list).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Clear list" })).toHaveCount(0);
  });

  test("Previous and Next save changes before opening the other photo", async ({ page }) => {
    await tile(page, /^Photo 1/).click();
    await page.getByLabel("Caption").fill("First look");
    await page.getByRole("button", { name: "Next →" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Photo 2 of 3" })).toBeVisible();
    await expect(page.getByText("Photo 1 saved.")).toBeVisible();
    await expect(page.getByLabel("Caption")).toHaveValue("");

    await page.getByRole("button", { name: "← Previous" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Photo 1 of 3" })).toBeVisible();
    await expect(page.getByLabel("Caption")).toHaveValue("First look");
    // Nothing changed on photo 2, so nothing claims it was saved
    await expect(page).not.toHaveURL(/saved=/);
    await expect(page.getByText("Photo 2 saved.")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "← Previous" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  test("makes a photo the cover and moves it", async ({ page }) => {
    await tile(page, /^Photo 2/).click();
    await expect(
      page.getByText("Photo 1 is the cover now. This photo would replace it."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Make this the page cover" }).click();
    await expect(page.getByText("This is now the page cover.")).toBeVisible();
    await expect(tile(page, "Photo 2 of 3, Cover, No description")).toBeVisible();
    await expect(tile(page, "Photo 1 of 3, No description")).toBeVisible();

    await page.getByRole("button", { name: "← Move to 1" }).click();
    await expect(page.getByText("Moved to 1.")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Photo 1 of 3" })).toBeVisible();
    await expect(tile(page, "Photo 1 of 3, Cover, No description")).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  test("asks before deleting a photo", async ({ page }) => {
    await tile(page, /^Photo 3/).click();
    const dialog = page.getByRole("dialog", { name: "Delete photo 3?" });
    await page.getByRole("link", { name: "Delete photo" }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Keep it" })).toBeFocused();
    // Nothing behind the dialog changes until it's confirmed
    await expect(page.getByRole("heading", { level: 2, name: "Photo 3 of 3" })).toBeVisible();
    await dialog.getByRole("button", { name: "Keep it" }).click();
    await expect(dialog).toBeHidden();
    await expect(tile(page, /^Photo \d of 3/)).toHaveCount(3);

    await page.getByRole("link", { name: "Delete photo" }).click();
    await dialog.getByRole("button", { name: "Delete photo" }).click();
    await expect(tile(page, /^Photo \d of 2/)).toHaveCount(2);
    await expect(page.getByText("2 photos · 2 have no description")).toBeVisible();
  });

  test("on phones, goes back to the photos after deleting one", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await tile(page, /^Photo 3/).click();
    await page.getByRole("link", { name: "Delete photo" }).click();
    const dialog = page.getByRole("dialog", { name: "Delete photo 3?" });
    await dialog.getByRole("button", { name: "Delete photo" }).click();
    await expect(tile(page, /^Photo \d of 2/)).toHaveCount(2);
    await expect(page.getByRole("heading", { name: /^Photos/ })).toBeInViewport();
    await expect(page.getByRole("heading", { name: "QR sticker" })).not.toBeInViewport();
  });

  test("warns before leaving with unsaved changes", async ({ page }) => {
    await tile(page, /^Photo 1/).click();
    await description(page).fill("Half-written");
    const albumLink = page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", {
      name: "Life with Fluffy",
    });

    await albumLink.click();
    const dialog = page.getByRole("dialog", { name: "Leave without saving?" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Keep editing" })).toBeFocused();
    await dialog.getByRole("button", { name: "Keep editing" }).click();
    await expect(dialog).toBeHidden();
    await expect(description(page)).toHaveValue("Half-written");

    await albumLink.click();
    await dialog.getByRole("button", { name: "Leave without saving" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Life with Fluffy" })).toBeVisible();
  });

  test("opens the editor as its own screen on phones", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await tile(page, /^Photo 2/).click();
    await expect(page.getByRole("heading", { level: 2, name: "Photo 2 of 3" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Photos on Box inspector" })).toBeHidden();

    await page.getByRole("link", { name: "← All photos on Box inspector" }).click();
    await expect(page.getByRole("list", { name: "Photos on Box inspector" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Photo 2 of 3" })).toHaveCount(0);
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`grid and editor are accessible in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await expectNoAccessibilityViolations(page);
      await tile(page, /^Photo 1/).click();
      await expect(page.getByRole("heading", { level: 2, name: "Photo 1 of 3" })).toBeVisible();
      await expectNoAccessibilityViolations(page);
    });
  }
});
