import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { LocalStorage } from "./local-storage";
import { createLocalStorage } from "./local-storage";
import { allMediaFileKeys, newStorageKey, photoFileKey, videoFileKey } from "./photo-files";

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
    for (const key of allMediaFileKeys(storageKey)) {
      await local.storage.putFile(key, jpeg);
    }
    expect(await local.storage.readStart(photoFileKey(storageKey, "thumb"), 2)).toEqual(
      new Uint8Array([0xff, 0xd8]),
    );

    await local.storage.deleteFiles(allMediaFileKeys(storageKey));
    for (const key of allMediaFileKeys(storageKey)) {
      expect(await local.storage.readStart(key, 2)).toBeNull();
    }
    // Deleting again is fine: missing files count as deleted
    await local.storage.deleteFiles(allMediaFileKeys(storageKey));
  });
});

describe("local video storage", () => {
  let dir: string;
  let clock: number;
  let local: LocalStorage;
  let fileKey: string;
  const bytes = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "scrapbook-storage-"));
    clock = Date.UTC(2026, 11, 15, 10, 20);
    local = createLocalStorage({ dir, secret: "test-secret", now: () => clock });
    fileKey = videoFileKey(newStorageKey());
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const putPart = async (url: string, body: Uint8Array) => {
    const target = new URL(url, "http://localhost");
    const request = new Request(target, { method: "PUT", body: new Uint8Array(body) });
    return (await local.handleUpload(request, fileKey)).status;
  };

  const openUpload = async () => {
    await local.storage.startParts(fileKey);
    return (await local.storage.findParts(fileKey))!.uploadId;
  };

  const stored = async () => {
    const uploadId = await openUpload();
    // Out of order, as a retried part would arrive
    const second = await local.storage.signPart(fileKey, uploadId, 2, 4);
    const first = await local.storage.signPart(fileKey, uploadId, 1, 6);
    expect(await putPart(second.url, bytes.subarray(6))).toBe(200);
    expect(await putPart(first.url, bytes.subarray(0, 6))).toBe(200);
    const upload = (await local.storage.findParts(fileKey))!;
    expect(upload.parts.map((part) => [part.number, part.bytes])).toEqual([
      [1, 6],
      [2, 4],
    ]);
    await local.storage.completeParts(fileKey, upload);
  };

  const download = async (range?: string) =>
    local.handleDownload(
      new Request(new URL(await local.storage.signDownload(fileKey), "http://localhost"), {
        headers: range ? { range } : {},
      }),
      fileKey,
    );

  it("joins the parts in order and serves the video", async () => {
    await stored();
    expect(await local.storage.fileSize(fileKey)).toBe(10);
    expect(await local.storage.findParts(fileKey)).toBeNull();
    const response = await download();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("video/mp4");
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  });

  it.each([
    ["bytes=2-5", "bytes 2-5/10", [2, 3, 4, 5]],
    ["bytes=7-", "bytes 7-9/10", [7, 8, 9]],
    ["bytes=-2", "bytes 8-9/10", [8, 9]],
    ["bytes=8-100", "bytes 8-9/10", [8, 9]],
  ])("serves the piece asked for with %s", async (range, contentRange, expected) => {
    await stored();
    const response = await download(range);
    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe(contentRange);
    expect(response.headers.get("content-length")).toBe(String(expected.length));
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual(expected);
  });

  it("refuses a piece past the end", async () => {
    await stored();
    const response = await download("bytes=10-");
    expect(response.status).toBe(416);
    expect(response.headers.get("content-range")).toBe("bytes */10");
  });

  it("refuses a part that isn't the signed size, number or upload", async () => {
    const uploadId = await openUpload();
    const { url } = await local.storage.signPart(fileKey, uploadId, 1, 10);
    expect(await putPart(url, bytes.subarray(1))).toBe(403);
    for (const [name, value] of [
      ["partNumber", "2"],
      ["uploadId", `1-${crypto.randomUUID()}`],
      ["uploadId", "../../elsewhere"],
    ] as const) {
      const changed = new URL(url, "http://localhost");
      changed.searchParams.set(name, value);
      expect(await putPart(changed.toString(), bytes)).toBe(403);
    }
    clock += 11 * 60 * 1000;
    expect(await putPart(url, bytes)).toBe(403);
    expect((await local.storage.findParts(fileKey))?.parts).toEqual([]);
  });

  it("never takes a whole video in one go", async () => {
    const { url } = await local.storage.signUpload(fileKey, bytes.length);
    expect(await putPart(url, bytes)).toBe(403);
  });

  it("cancels only the uploads opened before the moment given", async () => {
    const uploadId = await openUpload();
    const { url } = await local.storage.signPart(fileKey, uploadId, 1, 10);
    expect(await local.storage.cancelUnfinishedParts(new Date(clock))).toBe(0);
    expect(await local.storage.cancelUnfinishedParts(new Date(clock + 1))).toBe(1);
    expect(await local.storage.findParts(fileKey)).toBeNull();
    expect(await putPart(url, bytes)).toBe(404);
  });
});
