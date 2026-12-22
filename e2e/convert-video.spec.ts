import type * as MediabunnyModule from "mediabunny";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { mp4Info } from "../src/lib/mp4";
import { addPage, assignOwnIpAddress, createAlbum, signUpAndVerify } from "./helpers";

// Converts videos for real, in an installed Chrome or Edge: Playwright's own
// browsers come without the H.264 encoder this needs (playwright.config.ts).

const place = "+35.6586+139.7454/";

type Recording = { width: number; height: number; framesPerSecond: number; withSound?: boolean };

// Draws and encodes a short video in the page, with a place in it, like a
// phone's. Sound is Opus, which has to be converted to AAC.
const record = async (page: Page, recording: Recording) => {
  // A page of its own, so nothing of this reaches the site's own page
  const studio = await page.context().newPage();
  await studio.goto("/sign-in");
  await studio.addScriptTag({ path: "node_modules/mediabunny/dist/bundles/mediabunny.cjs" });
  const base64 = await studio.evaluate(
    async ({ width, height, framesPerSecond, withSound, place }) => {
      const { Mediabunny: media } = window as unknown as {
        Mediabunny: typeof MediabunnyModule;
      };
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d")!;
      const target = new media.BufferTarget();
      const output = new media.Output({
        format: new media.Mp4OutputFormat({ metadataFormat: "mdta" }),
        target,
      });
      const quality = new media.Quality({ bitrate: 8_000_000 });
      const pictures = new media.CanvasSource(canvas, { codec: "avc", quality });
      const sound = new media.AudioBufferSource({
        codec: "opus",
        quality: new media.Quality("medium"),
      });
      output.addVideoTrack(pictures, { name: "Fluffy at home" });
      if (withSound) output.addAudioTrack(sound);
      output.setMetadataTags({ raw: { "com.apple.quicktime.location.ISO6709": place } });
      await output.start();
      const seconds = 2;
      for (let frame = 0; frame < seconds * framesPerSecond; frame += 1) {
        // Orange with a moving bar, so a frame that went missing is noticed
        context.fillStyle = "rgb(230, 120, 20)";
        context.fillRect(0, 0, width, height);
        context.fillStyle = "white";
        context.fillRect((frame * 9) % width, 0, 40, height / 4);
        await pictures.add(frame / framesPerSecond, 1 / framesPerSecond);
      }
      if (withSound) {
        const buffer = new AudioBuffer({ length: 48_000 * seconds, sampleRate: 48_000 });
        buffer.getChannelData(0).forEach((_, at, samples) => {
          samples[at] = Math.sin(at / 20) / 4;
        });
        await sound.add(buffer);
      }
      await output.finalize();
      const bytes = new Uint8Array(target.buffer!);
      let text = "";
      for (const byte of bytes) text += String.fromCharCode(byte);
      return btoa(text);
    },
    { ...recording, place },
  );
  await studio.close();
  return Buffer.from(base64, "base64");
};

const addVideo = async (page: Page, buffer: Buffer) => {
  await page.locator('input[type="file"]').setInputFiles({
    name: "recording.mp4",
    mimeType: "video/mp4",
    buffer,
  });
};

// Opens the added video as its owner and reads the file that was stored
const readStored = async (page: Page) => {
  await expect(page.getByRole("status").filter({ hasText: "1 video added." })).toBeVisible({
    timeout: 45_000,
  });
  await page.getByRole("link", { name: /^Video 1 of 1, 2 seconds/ }).click();
  const player = page.locator("video");
  const address = new URL((await player.getAttribute("src"))!, page.url());
  const bytes = new Uint8Array(await (await page.request.get(address.href)).body());
  return { player, bytes, info: mp4Info(bytes, bytes.length) };
};

test.beforeEach(async ({ page }) => {
  await assignOwnIpAddress(page);
  await signUpAndVerify(page, "Filmmaker");
  await createAlbum(page, "Life with Fluffy");
  await addPage(page, { title: "Balloon ride" });
  await page.getByRole("link", { name: "Balloon ride", exact: true }).click();
});

test("makes a large video smaller, without its location", async ({ page }) => {
  const recording = await record(page, { width: 1920, height: 1080, framesPerSecond: 60 });
  expect(recording.includes(place)).toBe(true);
  await addVideo(page, recording);

  const { player, bytes, info } = await readStored(page);
  expect(info).toMatchObject({ width: 1280, height: 720, hasMetadata: false });
  expect(Math.abs((info?.durationMs ?? 0) - 2000)).toBeLessThan(100);
  expect(Buffer.from(bytes).includes(place)).toBe(false);
  expect(Buffer.from(bytes).includes("Fluffy")).toBe(false);

  // It plays, and shows the colour it was filmed in
  const colour = await player.evaluate(async (video: HTMLVideoElement) => {
    video.muted = true;
    await video.play();
    await new Promise((resolve) => video.requestVideoFrameCallback(resolve));
    const context = new OffscreenCanvas(1, 1).getContext("2d")!;
    context.drawImage(video, 0, 600, 100, 100, 0, 0, 1, 1);
    return [...context.getImageData(0, 0, 1, 1).data];
  });
  [230, 120, 20].forEach((value, at) => {
    expect(Math.abs((colour[at] ?? 0) - value)).toBeLessThan(25);
  });
});

test("keeps an upright video upright", async ({ page }) => {
  await addVideo(page, await record(page, { width: 1080, height: 1920, framesPerSecond: 30 }));
  const { info } = await readStored(page);
  expect(info).toMatchObject({ width: 720, height: 1280, hasMetadata: false });
});

test("converts the sound, or says that it can't", async ({ page }) => {
  const recording = await record(page, {
    width: 1920,
    height: 1080,
    framesPerSecond: 30,
    withSound: true,
  });
  await addVideo(page, recording);
  // Chrome has no AAC encoder on Linux
  const canEncodeSound = await page.evaluate(
    async () =>
      (
        await AudioEncoder.isConfigSupported({
          codec: "mp4a.40.2",
          sampleRate: 48_000,
          numberOfChannels: 1,
          bitrate: 128_000,
        })
      ).supported,
  );
  if (!canEncodeSound) {
    await expect(page.getByText("can't convert this video's sound")).toBeVisible({
      timeout: 45_000,
    });
    return;
  }
  const { bytes } = await readStored(page);
  expect(Buffer.from(bytes).includes("mp4a")).toBe(true);
});
