import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PhotoSize } from "@/lib/photo";
import { seenByEveryone } from "@/lib/audience";
import { createAlbum } from "@/server/albums/queries";
import { albums, users } from "@/server/db/schema";
import type { AlbumMembership } from "@/server/members/membership";
import { createPage } from "@/server/pages/queries";
import type { LocalStorage } from "@/server/storage/local-storage";
import { createLocalStorage } from "@/server/storage/local-storage";
import { photoFileKey } from "@/server/storage/photo-files";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import { commentSegment, exifSegment, jpegBytes } from "@/test/jpeg-bytes";
import { createTestDatabase, createTestUser } from "@/test/test-database";
import { findPhoto, listPhotos } from "./queries";
import type { StartUploadResult } from "./uploads";
import { finishUpload, startUpload } from "./uploads";

describe("photo uploads", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  let dir: string;
  let local: LocalStorage;
  let alice: AlbumMembership;
  let bobsOwnAlbum: AlbumMembership;
  let pageId: string;

  // A 1600 × 1200 photo, stored as 1600 × 1200, 1280 × 960 and 480 × 360
  const files = (overrides: Partial<Record<PhotoSize, Uint8Array>> = {}) => ({
    large: jpegBytes({ width: 1600, height: 1200 }),
    medium: jpegBytes({ width: 1280, height: 960 }),
    thumb: jpegBytes({ width: 480, height: 360 }),
    ...overrides,
  });

  const requestFor = (made: Record<PhotoSize, Uint8Array>, takenOn: string | null = null) => ({
    width: 1600,
    height: 1200,
    bytes: { thumb: made.thumb.length, medium: made.medium.length, large: made.large.length },
    takenOn,
  });

  const upload = async (started: StartUploadResult, made: Record<PhotoSize, Uint8Array>) => {
    if (started.status !== "started") throw new Error(`Not started: ${started.status}`);
    for (const size of ["thumb", "medium", "large"] as const) {
      const { url, headers } = started.uploads[size];
      const target = new URL(url, "http://localhost");
      const response = await local.handleUpload(
        new Request(target, { method: "PUT", headers, body: new Uint8Array(made[size]) }),
        target.pathname.replace("/api/dev-storage/", ""),
      );
      expect(response.status).toBe(200);
    }
    return started.photoId;
  };

  beforeAll(async () => {
    db = await createTestDatabase();
    dir = await mkdtemp(join(tmpdir(), "scrapbook-uploads-"));
    local = createLocalStorage({ dir, secret: "test-secret" });
  }, 60_000);

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await db.delete(albums);
    await db.delete(users);
    const aliceId = toUserIdFromVerifiedSession(await createTestUser(db, "alice"));
    const bobId = toUserIdFromVerifiedSession(await createTestUser(db, "bob"));
    alice = (await createAlbum(db, aliceId, { title: "Fluffy", description: null })).ownership;
    bobsOwnAlbum = (await createAlbum(db, bobId, { title: "Bob's", description: null })).ownership;
    const page = await createPage(db, alice, {
      title: "Box inspector",
      description: null,
      date: null,
      stickerLabel: null,
      seenBy: seenByEveryone,
    });
    if (!page) throw new Error("Page was not created");
    pageId = page.id;
  });

  it("shows a photo once its files pass the checks, with its date", async () => {
    const made = files();
    const started = await startUpload(
      db,
      local.storage,
      alice,
      pageId,
      requestFor(made, "2022-05-13"),
    );
    const photoId = await upload(started, made);
    expect(await listPhotos(db, alice, pageId)).toEqual([]);

    expect(await finishUpload(db, local.storage, alice, photoId)).toEqual({ status: "ready" });
    expect(await listPhotos(db, alice, pageId)).toMatchObject([
      { id: photoId, width: 1600, height: 1200, takenOn: "2022-05-13" },
    ]);
    // Finishing twice does nothing
    expect(await finishUpload(db, local.storage, alice, photoId)).toEqual({ status: "not-found" });
  });

  it("deletes a photo whose file still has metadata", async () => {
    const made = files({
      medium: jpegBytes({
        width: 1280,
        height: 960,
        extra: [exifSegment({ original: "2022:05:13 10:00:00" })],
      }),
    });
    const photoId = await upload(
      await startUpload(db, local.storage, alice, pageId, requestFor(made)),
      made,
    );
    const photo = await findPhoto(db, alice, photoId);

    expect(await finishUpload(db, local.storage, alice, photoId)).toEqual({ status: "rejected" });
    expect(await findPhoto(db, alice, photoId)).toBeNull();
    expect(await local.storage.readStart(photoFileKey(photo!.storageKey, "large"), 2)).toBeNull();
  });

  it("deletes a photo with a comment, a wrong size or a file that isn't a JPEG", async () => {
    for (const bad of [
      { thumb: jpegBytes({ width: 480, height: 360, extra: [commentSegment("hi")] }) },
      { thumb: jpegBytes({ width: 360, height: 480 }) },
      { large: new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>") },
    ]) {
      const made = files(bad);
      const photoId = await upload(
        await startUpload(db, local.storage, alice, pageId, requestFor(made)),
        made,
      );
      expect(await finishUpload(db, local.storage, alice, photoId)).toEqual({ status: "rejected" });
    }
    expect(await listPhotos(db, alice, pageId)).toEqual([]);
  });

  it("deletes a photo whose files never arrived", async () => {
    const started = await startUpload(db, local.storage, alice, pageId, requestFor(files()));
    if (started.status !== "started") throw new Error("Not started");
    expect(await finishUpload(db, local.storage, alice, started.photoId)).toEqual({
      status: "rejected",
    });
  });

  it("refuses uploads from the demo, whose login is public", async () => {
    // createTestUser("demo") gives the demo's address, demo@example.com
    const demoId = toUserIdFromVerifiedSession(await createTestUser(db, "demo"));
    const demoAlbum = (await createAlbum(db, demoId, { title: "Demo", description: null }))
      .ownership;
    const demoPage = await createPage(db, demoAlbum, {
      title: "Box inspector",
      description: null,
      date: null,
      stickerLabel: null,
      seenBy: seenByEveryone,
    });
    const started = await startUpload(
      db,
      local.storage,
      demoAlbum,
      demoPage.id,
      requestFor(files()),
    );
    expect(started).toEqual({ status: "demo" });
    expect(await listPhotos(db, demoAlbum, demoPage.id)).toEqual([]);
  });

  it("refuses requests that don't describe what the browser makes", async () => {
    const made = files();
    for (const request of [
      { ...requestFor(made), width: 3000 },
      { ...requestFor(made), bytes: { ...requestFor(made).bytes, large: 50 * 1024 * 1024 } },
      { ...requestFor(made), takenOn: "13 May" },
      { ...requestFor(made), height: -1 },
      "not an object",
    ]) {
      expect(await startUpload(db, local.storage, alice, pageId, request)).toEqual({
        status: "invalid",
      });
    }
  });

  it("gives another album nothing to start or finish", async () => {
    const made = files();
    expect(await startUpload(db, local.storage, bobsOwnAlbum, pageId, requestFor(made))).toEqual({
      status: "page-not-found",
    });

    const photoId = await upload(
      await startUpload(db, local.storage, alice, pageId, requestFor(made)),
      made,
    );
    expect(await finishUpload(db, local.storage, bobsOwnAlbum, photoId)).toEqual({
      status: "not-found",
    });
    expect((await findPhoto(db, alice, photoId))?.status).toBe("pending");
  });
});
