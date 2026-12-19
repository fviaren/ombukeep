import { expect, test } from "@playwright/test";
import { testVideoAlbum } from "../src/content/test-videos";
import {
  expectLocked,
  expectNoAccessibilityViolations,
  openTestVideos,
  openVisitorPhone,
  previewTestVideos,
  unlock,
} from "./helpers";

// Nobody can upload a video yet, so these use the demo's "Test videos" album.
// Whether a browser here can decode the video differs (Playwright's Chromium
// can't), so nothing depends on the picture moving.

const videoFile = /\/video\.mp4/;

test("a video gets no link before the album password, and one after", async ({ page, browser }) => {
  const { shortLink } = await openTestVideos(page);
  const visitor = await openVisitorPhone(browser);
  await visitor.goto(shortLink);
  await expectLocked(visitor);
  expect(await visitor.content()).not.toMatch(videoFile);

  await unlock(visitor, testVideoAlbum.visitorPassword);
  const link = await visitor
    .getByRole("link", { name: /^Play video 2 of 4, 6 seconds/ })
    .getAttribute("href");
  expect(link).toMatch(videoFile);

  const address = new URL(link ?? "", shortLink);
  const first = await visitor.request.get(address.href, { headers: { range: "bytes=0-99" } });
  expect(first.status()).toBe(206);
  // The link is the key: without its signature, the file stays closed
  address.search = "";
  expect((await visitor.request.get(address.href)).ok()).toBe(false);
  await visitor.context().close();
});

test("videos open in the viewer among the photos", async ({ page }) => {
  await previewTestVideos(page);
  await expect(page.getByText("2 photos · 2 videos")).toBeVisible();
  const opener = page.getByRole("link", { name: /^Play video 2 of 4, 6 seconds/ });
  await opener.focus();
  await page.keyboard.press("Enter");

  const viewer = page.getByRole("dialog");
  await expect(viewer).toHaveAccessibleName("Video 2 of 4, Balloon ride");
  const player = viewer.locator("video");
  await expect(player).toHaveAttribute("aria-label", /^Video, 6 seconds: A drawn hot-air balloon/);
  await expect(player).toHaveAttribute("controls", "");
  await expect(viewer.getByText("Up, up and away")).toBeVisible();
  await expect(viewer.getByRole("button", { name: "Previous photo" })).toBeVisible();
  await expectNoAccessibilityViolations(page);

  // On the player, the arrows belong to it
  await player.focus();
  await page.keyboard.press("ArrowRight");
  await expect(viewer).toHaveAccessibleName("Video 2 of 4, Balloon ride");

  // Moving on to another video doesn't start it
  await viewer.getByRole("button", { name: "Next video" }).click();
  await expect(viewer).toHaveAccessibleName("Video 3 of 4, Balloon ride");
  await expect(player).toHaveCount(1);
  await expect(player).toHaveJSProperty("paused", true);

  // A paused video shows our play circle to the mouse. Keyboards and screen
  // readers have the player's own button.
  const circle = viewer.locator('button[aria-hidden="true"]');
  await expect(circle).toBeVisible();
  await expect(circle).toHaveAttribute("tabindex", "-1");
  await player.dispatchEvent("play");
  await expect(circle).toHaveCount(0);
  await player.dispatchEvent("pause");
  await expect(circle).toBeVisible();

  // On a photo, no player is left to keep playing
  await page.keyboard.press("ArrowRight");
  await expect(viewer).toHaveAccessibleName("Photo 4 of 4, Balloon ride");
  await expect(player).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
});

test("a video continues where the visitor left it", async ({ page }) => {
  // Stands in for a browser that plays the video: it remembers the time it's
  // told, and says the video is ready
  await page.addInitScript(() => {
    const times = new WeakMap<object, number>();
    Object.defineProperties(HTMLMediaElement.prototype, {
      currentTime: {
        get(this: object) {
          return times.get(this) ?? 0;
        },
        set(this: object, seconds: number) {
          times.set(this, seconds);
        },
      },
      readyState: { get: () => HTMLMediaElement.HAVE_METADATA },
    });
  });
  await previewTestVideos(page);
  await page.getByRole("link", { name: /^Play video 2 of 4/ }).click();
  const viewer = page.getByRole("dialog");
  const player = viewer.locator("video");
  await player.evaluate((video: HTMLVideoElement) => {
    video.currentTime = 3;
    video.dispatchEvent(new Event("timeupdate"));
  });

  await viewer.getByRole("button", { name: "Next video" }).click();
  await player.dispatchEvent("loadedmetadata");
  await expect(player).toHaveJSProperty("currentTime", 0);
  await viewer.getByRole("button", { name: "Previous video" }).click();
  await player.dispatchEvent("loadedmetadata");
  await expect(player).toHaveJSProperty("currentTime", 3);
  await expect(player).toHaveJSProperty("paused", true);
});

test("a video whose link has expired asks for a fresh one", async ({ page }) => {
  await page.route(videoFile, (route) => route.fulfill({ status: 403, body: "" }));
  await previewTestVideos(page);
  const refresh = page.waitForRequest((request) => request.headers()["rsc"] === "1");
  await page.getByRole("link", { name: /^Play video 2 of 4/ }).click();
  await refresh;
});

test("sheets count videos, and one can be the cover", async ({ page }) => {
  await previewTestVideos(page);
  await page.getByRole("link", { name: testVideoAlbum.title }).click();
  await expect(page.getByRole("link", { name: /^Page 1/ })).toHaveAccessibleName(
    /2 photos · 2 videos/,
  );
  await expect(page.getByRole("link", { name: /^Page 2/ })).toHaveAccessibleName(
    /^Page 2 ?, 1 video ?, Video, 6 seconds ?, Only a video$/,
  );
});

test("members see which items are videos, and play them in the editor", async ({ page }) => {
  await openTestVideos(page);
  const grid = page.getByRole("list", { name: "Photos and videos on Balloon ride" });
  await grid.getByRole("link", { name: /^Video 2 of 4, 6 seconds/ }).click();
  await expect(page.getByRole("heading", { name: "Video 2 of 4" })).toBeVisible();
  await expect(page.locator("video")).toHaveAttribute("controls", "");
  await expect(page.getByRole("link", { name: "Delete video" })).toBeVisible();
  await expectNoAccessibilityViolations(page);
});

test.describe("pages with videos are accessible", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await previewTestVideos(page);
      await expectNoAccessibilityViolations(page);
      await page.getByRole("link", { name: testVideoAlbum.title }).click();
      await expect(page.getByRole("link", { name: /^Page 2/ })).toBeVisible();
      await expectNoAccessibilityViolations(page);
    });
  }
});
