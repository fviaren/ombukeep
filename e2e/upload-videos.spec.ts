import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import {
  addPage,
  assignOwnIpAddress,
  createAlbum,
  demoPhoto,
  expectNoAccessibilityViolations,
  signUpAndVerify,
} from "./helpers";

// Adding videos, from the picked file to the page. Playwright's own browsers
// can't convert video, so here the worker that does it answers with files
// made earlier. e2e/convert-video.spec.ts converts for real.

const testFile = (name: string) => readFileSync(`demo/test-videos/${name}`).toString("base64");

// What the stand-in does depends on the name of the picked file
const video = (name: string) => ({ name, mimeType: "video/mp4", buffer: Buffer.from("picked") });
const wentWell = video("balloon.mp4");
const takesForever = video("slow.mp4");
const hasOddSound = video("odd-sound.mp4");

const replaceConverter = (page: Page) =>
  page.addInitScript(
    ({ mp4, poster, thumb }) => {
      const blob = (base64: string, type: string) =>
        new Blob([Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0))], { type });
      const RealWorker = window.Worker;
      const tried = new Set<string>();
      window.Worker = class extends RealWorker {
        override postMessage(message: unknown) {
          if (!(message instanceof File) || !message.type.startsWith("video/")) {
            return super.postMessage(message);
          }
          const answer = (data: unknown) =>
            this.dispatchEvent(new MessageEvent("message", { data }));
          if (message.name === "odd-sound.mp4") {
            return answer({ type: "result", result: { status: "cannot-convert-sound" } });
          }
          answer({ type: "progress", percent: 40 });
          // Never ends the first time, so there's something to cancel
          if (message.name.startsWith("slow") && !tried.has(message.name)) {
            tried.add(message.name);
            return;
          }
          const large = blob(poster, "image/jpeg");
          answer({
            type: "result",
            result: {
              status: "converted",
              video: {
                width: 960,
                height: 540,
                durationMs: 6000,
                takenOn: "2026-05-13",
                file: blob(mp4, "video/mp4"),
                poster: { large, medium: large, thumb: blob(thumb, "image/jpeg") },
              },
            },
          });
        }
      };
    },
    {
      mp4: testFile("wide.mp4"),
      poster: testFile("wide-poster.jpg"),
      thumb: testFile("wide-thumb.jpg"),
    },
  );

const list = (page: Page) => page.getByRole("region", { name: "Photos and videos being added" });
const row = (page: Page, name: string) =>
  list(page).getByRole("listitem").filter({ hasText: name });
const pick = (page: Page, files: Parameters<ReturnType<Page["locator"]>["setInputFiles"]>[0]) =>
  page.locator('input[type="file"]').setInputFiles(files);
const expectAdded = (page: Page, text: string) =>
  expect(page.getByRole("status").filter({ hasText: `${text} added.` })).toBeVisible({
    timeout: 30_000,
  });

test.beforeEach(async ({ page }) => {
  await replaceConverter(page);
  await assignOwnIpAddress(page);
  await signUpAndVerify(page, "Filmmaker");
  await createAlbum(page, "Life with Fluffy");
  await addPage(page, { title: "Balloon ride" });
  await page.getByRole("link", { name: "Balloon ride", exact: true }).click();
  await expect(page.getByText("No photos or videos on this page yet.")).toBeVisible();
});

test("adds photos and a video in one go, photos first", async ({ page }) => {
  await pick(page, [
    wentWell,
    {
      name: "box.jpg",
      mimeType: "image/jpeg",
      buffer: readFileSync(demoPhoto("box-inspector-1.jpg")),
    },
  ]);
  await expectAdded(page, "1 photo and 1 video");
  const grid = page.getByRole("list", { name: "Photos and videos on Balloon ride" });
  await expect(grid.getByRole("link").nth(0)).toHaveAccessibleName(/^Photo 1 of 2/);
  await expect(grid.getByRole("link").nth(1)).toHaveAccessibleName(/^Video 2 of 2, 6 seconds/);

  // The day it was recorded is filled in
  await grid.getByRole("link").nth(1).click();
  await expect(page.getByRole("heading", { name: "Video 2 of 2" })).toBeVisible();
  await expect(page.locator("input[type=date]")).toHaveValue("2026-05-13");

  await page.getByRole("link", { name: "Preview as a visitor" }).click();
  await expect(page.getByText("1 photo · 1 video")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Play video 2 of 2, 6 seconds/ })).toBeVisible();
});

test("a break in the connection only repeats what was lost", async ({ page }) => {
  let attempts = 0;
  await page.route(
    (url) => url.pathname.endsWith("/video.mp4"),
    async (route) => {
      if (route.request().method() !== "PUT") return route.fallback();
      attempts += 1;
      return attempts === 1 ? route.abort("connectionreset") : route.fallback();
    },
  );
  await pick(page, wentWell);
  await expectAdded(page, "1 video");
  expect(attempts).toBe(2);
});

test("a video can be cancelled and tried again", async ({ page }) => {
  await pick(page, takesForever);
  const slow = row(page, "slow.mp4");
  await expect(slow).toContainText("Converting… 40%");
  await expect(list(page)).toContainText("Keep this page open");
  await expectNoAccessibilityViolations(page);

  // Leaving now would stop it
  await page.getByRole("link", { name: "Your albums" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Videos are still being added" });
  await dialog.getByRole("button", { name: "Stay here" }).click();

  await slow.getByRole("button", { name: "Cancel slow.mp4" }).press("Enter");
  await expect(slow).toContainText("Cancelled");
  const retry = slow.getByRole("button", { name: "Try again slow.mp4" });
  await expect(retry).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(slow).toContainText("Added", { timeout: 30_000 });
});

test("picking more keeps what isn't on the page yet in the list", async ({ page }) => {
  await pick(page, [takesForever, video("slow-too.mp4")]);
  await row(page, "slow.mp4").getByRole("button", { name: "Cancel slow.mp4" }).click();
  await expect(row(page, "slow-too.mp4")).toContainText("Converting… 40%");

  await pick(page, wentWell);
  await expect(row(page, "slow.mp4")).toContainText("Cancelled");
  await expect(row(page, "balloon.mp4")).toContainText("Waiting");
  await row(page, "slow-too.mp4").getByRole("button", { name: "Cancel slow-too.mp4" }).click();
  await expectAdded(page, "1 video");

  // With nothing left to add, only what's on the page makes room
  await pick(page, video("second.mp4"));
  await expect(row(page, "second.mp4")).toContainText("Added", { timeout: 30_000 });
  await expect(row(page, "balloon.mp4")).toHaveCount(0);
  await expect(row(page, "slow.mp4").getByRole("button", { name: /^Try again/ })).toBeVisible();
  await page.getByRole("button", { name: "Clear list" }).click();
  await expect(list(page).getByRole("listitem")).toHaveCount(0);
});

test("cancelling an upload frees its storage", async ({ page }) => {
  await page.route(
    (url) => url.pathname.endsWith("/video.mp4"),
    (route) => (route.request().method() === "PUT" ? undefined : route.fallback()),
  );
  await pick(page, wentWell);
  const item = row(page, wentWell.name);
  await expect(item).toContainText("Uploading…");
  await item.getByRole("button", { name: /^Cancel/ }).click();
  await expect(item).toContainText("Cancelled");
  await page.reload();
  await expect(page.getByText(/^Your storage: 0 MB/)).toBeVisible();
  await expect(page.getByText("No photos or videos on this page yet.")).toBeVisible();
});

test("says why a video wasn't added, and goes on with the next", async ({ page }) => {
  await pick(page, [hasOddSound, video("z-balloon.mp4")]);
  await expectAdded(page, "1 video");
  const odd = row(page, "odd-sound.mp4");
  await expect(odd).toContainText("Not added");
  await expect(odd).toContainText("can't convert this video's sound");
  // Trying again here would end the same way
  await expect(odd.getByRole("button")).toHaveCount(0);
  await expectNoAccessibilityViolations(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await expectNoAccessibilityViolations(page);
});

test("mentions dragging files with a mouse", async ({ page }) => {
  await expect(page.getByText("Drag photos and videos here, or")).toBeVisible();
});

test.describe("on a touch screen", () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test("only offers the button", async ({ page }) => {
    await expect(page.getByRole("button", { name: "Choose photos or videos" })).toBeVisible();
    await expect(page.getByText("Drag photos and videos here, or")).toBeHidden();
  });
});
