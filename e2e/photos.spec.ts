import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import {
  addPage,
  assignOwnIpAddress,
  createAlbum,
  expectNoAccessibilityViolations,
  signUpAndVerify,
} from "./helpers";

const demoPhoto = (name: string) => path.resolve("demo/photos/life-with-fluffy", name);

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
    await expect(page.getByText("No photos on this page yet.")).toBeVisible();
    await page
      .locator('input[type="file"]')
      .setInputFiles([demoPhoto("box-inspector-1.jpg"), demoPhoto("box-inspector-2.jpg")]);

    await expect(page.getByRole("status").filter({ hasText: "2 photos added." })).toBeVisible({
      timeout: 30_000,
    });
    const photos = page.getByRole("img", { name: /^Photo \d of 2 from Box inspector$/ });
    await expect(photos).toHaveCount(2);
    // The images load through their signed links
    await expect
      .poll(() => photos.first().evaluate((image: HTMLImageElement) => image.naturalWidth))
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
      "notes.txt was left out: only JPEG, PNG and WebP photos can be added.",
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
    await expect(page.getByRole("list", { name: "Photos being added" })).toContainText(privateName);
    await expect(page.getByRole("status").filter({ hasText: "1 photo added." })).toBeVisible({
      timeout: 30_000,
    });

    expect(sent.some((text) => text.includes("grandmas"))).toBe(false);
    await page.reload();
    await expect(page.getByText(privateName)).toHaveCount(0);
  });

  test("never serves a file without a valid signed link", async ({ page }) => {
    await page.locator('input[type="file"]').setInputFiles(demoPhoto("box-inspector-4.jpg"));
    const photo = page.getByRole("img", { name: /^Photo 1 of 1/ });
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
