import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seenByEveryone } from "@/lib/audience";
import { storageQuotaBytes } from "@/lib/media";
import { videoPartBytes } from "@/lib/video";
import { createAlbum } from "@/server/albums/queries";
import { albums, users } from "@/server/db/schema";
import type { AlbumMembership } from "@/server/members/membership";
import { createPage } from "@/server/pages/queries";
import type { LocalStorage } from "@/server/storage/local-storage";
import { createLocalStorage } from "@/server/storage/local-storage";
import { photoFileKey, videoFileKey } from "@/server/storage/photo-files";
import type { SignedUpload } from "@/server/storage/photo-storage";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import { exifSegment, jpegBytes } from "@/test/jpeg-bytes";
import { locationBox, mp4Bytes } from "@/test/mp4-bytes";
import { createTestDatabase, createTestUser } from "@/test/test-database";
import { findItem, listItems } from "./queries";
import { finishUpload } from "./uploads";
import type { PartUpload, StartVideoUploadResult } from "./video-uploads";
import {
  cancelVideoUpload,
  finishVideoUpload,
  renewVideoUpload,
  startVideoUpload,
} from "./video-uploads";

describe("video uploads", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  let dir: string;
  let clock: number;
  let local: LocalStorage;
  let alice: AlbumMembership;
  let bobsOwnAlbum: AlbumMembership;
  let pageId: string;

  const poster = {
    large: jpegBytes({ width: 1280, height: 720 }),
    medium: jpegBytes({ width: 1280, height: 720 }),
    thumb: jpegBytes({ width: 480, height: 270 }),
  };

  const requestFor = (video: Uint8Array, overrides: Record<string, unknown> = {}) => ({
    width: 1280,
    height: 720,
    durationMs: 15_000,
    posterBytes: {
      thumb: poster.thumb.length,
      medium: poster.medium.length,
      large: poster.large.length,
    },
    videoBytes: video.length,
    takenOn: null,
    ...overrides,
  });

  const put = async ({ url, headers }: SignedUpload, body: Uint8Array) => {
    const target = new URL(url, "http://localhost");
    const response = await local.handleUpload(
      new Request(target, { method: "PUT", headers, body: new Uint8Array(body) }),
      target.pathname.replace("/api/dev-storage/", ""),
    );
    return response.status;
  };

  const start = async (video: Uint8Array, overrides: Record<string, unknown> = {}) =>
    started(await startVideoUpload(db, local.storage, alice, pageId, requestFor(video, overrides)));

  const started = (result: StartVideoUploadResult) => {
    if (result.status !== "started") throw new Error(`Not started: ${result.status}`);
    return result;
  };

  const putPoster = async (links: Record<keyof typeof poster, SignedUpload>, files = poster) => {
    for (const size of ["thumb", "medium", "large"] as const) {
      expect(await put(links[size], files[size])).toBe(200);
    }
  };

  const putPart = (part: PartUpload, video: Uint8Array) =>
    put(part, video.subarray(part.start, part.start + part.bytes));

  // Sends everything, then asks the server to finish
  const upload = async (video: Uint8Array, overrides: Record<string, unknown> = {}) => {
    const { itemId, poster: links, parts } = await start(video, overrides);
    await putPoster(links);
    for (const part of parts) expect(await putPart(part, video)).toBe(200);
    const item = await findItem(db, alice, itemId);
    const { status } = await finishVideoUpload(db, local.storage, alice, itemId);
    return { itemId, status, storageKey: item!.storageKey };
  };

  beforeAll(async () => {
    db = await createTestDatabase();
    dir = await mkdtemp(join(tmpdir(), "scrapbook-videos-"));
  }, 60_000);

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    clock = Date.UTC(2026, 11, 15, 10, 20);
    local = createLocalStorage({ dir, secret: "test-secret", now: () => clock });
    await db.delete(albums);
    await db.delete(users);
    const aliceId = toUserIdFromVerifiedSession(await createTestUser(db, "alice"));
    const bobId = toUserIdFromVerifiedSession(await createTestUser(db, "bob"));
    alice = (await createAlbum(db, aliceId, { title: "Fluffy", description: null })).ownership;
    bobsOwnAlbum = (await createAlbum(db, bobId, { title: "Bob's", description: null })).ownership;
    pageId = (await addPage(alice)).id;
  });

  const addPage = async (membership: AlbumMembership) => {
    const page = await createPage(db, membership, {
      title: "Box inspector",
      description: null,
      date: null,
      stickerLabel: null,
      seenBy: seenByEveryone,
    });
    if (!page) throw new Error("Page was not created");
    return page;
  };

  it("shows a video once its files pass the checks", async () => {
    const video = mp4Bytes();
    const { itemId, poster: links, parts } = await start(video, { takenOn: "2026-05-13" });
    await putPoster(links);
    await putPart(parts[0]!, video);
    expect(await listItems(db, alice, pageId)).toEqual([]);

    expect(await finishVideoUpload(db, local.storage, alice, itemId)).toEqual({ status: "ready" });
    expect(await listItems(db, alice, pageId)).toMatchObject([
      { id: itemId, kind: "video", durationMs: 15_000, takenOn: "2026-05-13" },
    ]);
    // Finishing twice does nothing
    expect(await finishVideoUpload(db, local.storage, alice, itemId)).toEqual({
      status: "not-found",
    });
  });

  it("sends a long video in parts and continues after the links expired", async () => {
    const video = mp4Bytes({ durationMs: 60_000, pictureBytes: 2 * videoPartBytes + 5000 });
    const { itemId, poster: links, parts } = await start(video, { durationMs: 60_000 });
    expect(parts.map((part) => part.number)).toEqual([1, 2, 3]);
    await putPoster(links);
    expect(await putPart(parts[0]!, video)).toBe(200);

    clock += 11 * 60 * 1000;
    expect(await putPart(parts[1]!, video)).toBe(403);
    expect(await finishVideoUpload(db, local.storage, alice, itemId)).toEqual({
      status: "incomplete",
    });

    const renewed = await renewVideoUpload(db, local.storage, alice, itemId, video.length);
    if (renewed.status !== "renewed") throw new Error(renewed.status);
    expect(renewed.parts.map((part) => part.number)).toEqual([2, 3]);
    for (const part of renewed.parts) expect(await putPart(part, video)).toBe(200);

    const { storageKey } = (await findItem(db, alice, itemId))!;
    expect(await finishVideoUpload(db, local.storage, alice, itemId)).toEqual({ status: "ready" });
    const stored = await local.storage.readStart(videoFileKey(storageKey), video.length);
    expect(Buffer.from(stored!).equals(Buffer.from(video))).toBe(true);
  });

  it("finishes when the parts were joined but the answer got lost", async () => {
    const video = mp4Bytes();
    const { itemId, poster: links, parts } = await start(video);
    await putPoster(links);
    await putPart(parts[0]!, video);
    const fileKey = videoFileKey((await findItem(db, alice, itemId))!.storageKey);
    await local.storage.completeParts(fileKey, (await local.storage.findParts(fileKey))!);

    expect(await finishVideoUpload(db, local.storage, alice, itemId)).toEqual({ status: "ready" });
  });

  it.each([
    ["a location inside", mp4Bytes({ inMovie: [locationBox()] }), {}],
    ["another video format", mp4Bytes({ codec: "hvc1" }), {}],
    ["another size than declared", mp4Bytes({ width: 640, height: 360 }), {}],
    ["a longer duration than declared", mp4Bytes({ durationMs: 30_000 }), {}],
    ["more than 10 minutes", mp4Bytes({ durationMs: 600_900 }), { durationMs: 600_000 }],
    ["a file that isn't a video", new TextEncoder().encode("<html>hello</html>"), {}],
  ])("deletes a video with %s", async (_, video, overrides) => {
    const { itemId, status, storageKey } = await upload(video, overrides);
    expect(status).toBe("rejected");
    expect(await findItem(db, alice, itemId)).toBeNull();
    expect(await local.storage.fileSize(videoFileKey(storageKey))).toBeNull();
  });

  it("deletes a video whose poster still has metadata", async () => {
    const thumb = jpegBytes({
      width: 480,
      height: 270,
      extra: [exifSegment({ original: "2022:05:13 10:00:00" })],
    });
    const video = mp4Bytes();
    const posterBytes = { ...requestFor(video).posterBytes, thumb: thumb.length };
    const { itemId, poster: links, parts } = await start(video, { posterBytes });
    await putPoster(links, { ...poster, thumb });
    await putPart(parts[0]!, video);
    expect(await finishVideoUpload(db, local.storage, alice, itemId)).toEqual({
      status: "rejected",
    });
  });

  it("can't be finished as a photo, which would skip the video's checks", async () => {
    const { itemId, poster: links } = await start(mp4Bytes());
    await putPoster(links);
    expect(await finishUpload(db, local.storage, alice, itemId)).toEqual({ status: "not-found" });
    expect((await findItem(db, alice, itemId))?.status).toBe("pending");
  });

  it("refuses requests past the limits", async () => {
    const video = mp4Bytes();
    for (const overrides of [
      { width: 1920, height: 1080 },
      { durationMs: 10 * 60 * 1000 + 1 },
      { durationMs: 0 },
      { videoBytes: 50 * 1024 * 1024 },
      { videoBytes: 0 },
      { takenOn: "13 May" },
    ]) {
      expect(
        await startVideoUpload(db, local.storage, alice, pageId, requestFor(video, overrides)),
      ).toEqual({ status: "invalid" });
    }
  });

  it("counts videos against the storage of the account", async () => {
    const big = { durationMs: 600_000, videoBytes: 280 * 1024 * 1024 };
    for (let used = big.videoBytes; used < storageQuotaBytes; used += big.videoBytes) {
      await start(mp4Bytes(), big);
    }
    expect(
      await startVideoUpload(db, local.storage, alice, pageId, requestFor(mp4Bytes(), big)),
    ).toEqual({ status: "over-quota" });
  });

  it("refuses new links for more than was declared", async () => {
    const video = mp4Bytes();
    const { itemId } = await start(video);
    for (const bytes of [videoPartBytes * 4, 0, "1000"]) {
      expect(await renewVideoUpload(db, local.storage, alice, itemId, bytes)).toEqual({
        status: "invalid",
      });
    }
  });

  it("refuses uploads from the demo, whose login is public", async () => {
    const demoId = toUserIdFromVerifiedSession(await createTestUser(db, "demo"));
    const { ownership } = await createAlbum(db, demoId, { title: "Demo", description: null });
    const page = await addPage(ownership);
    expect(
      await startVideoUpload(db, local.storage, ownership, page.id, requestFor(mp4Bytes())),
    ).toEqual({ status: "demo" });
  });

  it("frees the storage of a cancelled video, but never removes a finished one", async () => {
    const { itemId, poster: links } = await start(mp4Bytes());
    await putPoster(links);
    const { storageKey } = (await findItem(db, alice, itemId))!;
    await cancelVideoUpload(db, local.storage, alice, itemId);
    expect(await findItem(db, alice, itemId)).toBeNull();
    expect(await local.storage.fileSize(photoFileKey(storageKey, "thumb"))).toBeNull();

    const finished = await upload(mp4Bytes());
    await cancelVideoUpload(db, local.storage, alice, finished.itemId);
    expect((await findItem(db, alice, finished.itemId))?.status).toBe("ready");
  });

  it("gives another album nothing to start, renew, cancel or finish", async () => {
    const video = mp4Bytes();
    expect(
      await startVideoUpload(db, local.storage, bobsOwnAlbum, pageId, requestFor(video)),
    ).toEqual({ status: "page-not-found" });

    const { itemId } = await start(video);
    expect(await renewVideoUpload(db, local.storage, bobsOwnAlbum, itemId, video.length)).toEqual({
      status: "not-found",
    });
    expect(await finishVideoUpload(db, local.storage, bobsOwnAlbum, itemId)).toEqual({
      status: "not-found",
    });
    await cancelVideoUpload(db, local.storage, bobsOwnAlbum, itemId);
    expect((await findItem(db, alice, itemId))?.status).toBe("pending");
  });
});
