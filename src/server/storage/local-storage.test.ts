import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { LocalStorage } from "./local-storage";
import { createLocalStorage } from "./local-storage";
import { allPhotoFileKeys, newStorageKey, photoFileKey } from "./photo-files";

describe("local photo storage", () => {
  let dir: string;
  let clock: number;
  let local: LocalStorage;
  let fileKey: string;
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 1, 2, 3, 4]);

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "scrapbook-storage-"));
    clock = Date.UTC(2026, 11, 7, 10, 20);
    local = createLocalStorage({ dir, secret: "test-secret", now: () => clock });
    fileKey = photoFileKey(newStorageKey(), "large");
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const absolute = (url: string) => new URL(url, "http://localhost");

  const upload = async (
    url: string,
    { body = jpeg, contentType = "image/jpeg" }: { body?: Uint8Array; contentType?: string } = {},
  ) => {
    const target = absolute(url);
    const key = decodeURIComponent(target.pathname.replace("/api/dev-storage/", ""));
    return local.handleUpload(
      new Request(target, {
        method: "PUT",
        headers: { "content-type": contentType },
        body: new Uint8Array(body),
      }),
      key,
    );
  };

  const download = async (url: string, key = fileKey) =>
    local.handleDownload(new Request(absolute(url)), key);

  const uploaded = async () => {
    const { url } = await local.storage.signUpload(fileKey, jpeg.length);
    expect((await upload(url)).status).toBe(200);
  };

  it("stores an upload and serves it back with a viewing link", async () => {
    await uploaded();
    const response = await download(await local.storage.signDownload(fileKey));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(jpeg);
  });

  it("stores a file the server has itself", async () => {
    await local.storage.putFile(fileKey, jpeg);
    expect(await local.storage.readStart(fileKey, 4)).toEqual(jpeg.subarray(0, 4));
    await expect(local.storage.putFile("../outside.jpg", jpeg)).rejects.toThrow();
  });

  it("refuses an upload that isn't the signed type or size", async () => {
    const { url } = await local.storage.signUpload(fileKey, jpeg.length);
    expect((await upload(url, { contentType: "image/png" })).status).toBe(403);
    expect((await upload(url, { body: new Uint8Array([...jpeg, 0]) })).status).toBe(403);
    expect(await local.storage.readStart(fileKey, 4)).toBeNull();
  });

  it("refuses an expired upload link", async () => {
    const { url } = await local.storage.signUpload(fileKey, jpeg.length);
    clock += 11 * 60 * 1000;
    expect((await upload(url)).status).toBe(403);
  });

  it("refuses a tampered link", async () => {
    const { url } = await local.storage.signUpload(fileKey, jpeg.length);
    const bigger = absolute(url);
    bigger.searchParams.set("bytes", String(jpeg.length + 1));
    expect(
      (await upload(bigger.pathname + bigger.search, { body: new Uint8Array(9) })).status,
    ).toBe(403);

    const later = absolute(url);
    later.searchParams.set("expires", String(Number(later.searchParams.get("expires")) + 3600));
    expect((await upload(later.pathname + later.search)).status).toBe(403);
  });

  it("refuses a link used for another file", async () => {
    await uploaded();
    const link = await local.storage.signDownload(fileKey);
    const otherFile = photoFileKey(newStorageKey(), "large");
    expect((await download(link, otherFile)).status).toBe(403);
    expect((await download(link, fileKey.replace("large", "thumb"))).status).toBe(403);
  });

  it("refuses a viewing link used to upload", async () => {
    const link = absolute(await local.storage.signDownload(fileKey));
    link.searchParams.set("bytes", String(jpeg.length));
    expect((await upload(link.pathname + link.search)).status).toBe(403);
  });

  it("refuses paths outside the photos folder", async () => {
    await uploaded();
    const link = await local.storage.signDownload(fileKey);
    expect((await download(link, "../package.json")).status).toBe(403);
    expect((await download(link, `${fileKey}/../../x.jpg`)).status).toBe(403);
  });

  it("keeps a viewing link the same within the hour, valid for at least another hour", async () => {
    await uploaded();
    const first = await local.storage.signDownload(fileKey);
    clock += 30 * 60 * 1000;
    expect(await local.storage.signDownload(fileKey)).toBe(first);

    // Signed at 10:20 and 10:50, it works until 12:00
    clock += 69 * 60 * 1000;
    expect((await download(first)).status).toBe(200);
    clock += 2 * 60 * 1000;
    expect((await download(first)).status).toBe(403);
  });

  it("reads the start of a file and deletes all sizes", async () => {
    const storageKey = newStorageKey();
    for (const key of allPhotoFileKeys(storageKey)) {
      const { url } = await local.storage.signUpload(key, jpeg.length);
      expect((await upload(url)).status).toBe(200);
    }
    expect(await local.storage.readStart(photoFileKey(storageKey, "thumb"), 2)).toEqual(
      new Uint8Array([0xff, 0xd8]),
    );

    await local.storage.deleteFiles(allPhotoFileKeys(storageKey));
    for (const key of allPhotoFileKeys(storageKey)) {
      expect(await local.storage.readStart(key, 2)).toBeNull();
    }
    // Deleting again is fine: missing files count as deleted
    await local.storage.deleteFiles(allPhotoFileKeys(storageKey));
  });
});
