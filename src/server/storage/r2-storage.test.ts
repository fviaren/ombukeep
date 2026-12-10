import { afterEach, describe, expect, it, vi } from "vitest";
import { newStorageKey, photoFileKey } from "./photo-files";
import { createR2Storage } from "./r2-storage";

// The real bucket is only reached when deployed; these check the links we
// sign for it, without network access.
describe("R2 photo storage links", () => {
  let clock = Date.UTC(2026, 11, 7, 10, 20, 15);
  const r2 = createR2Storage({
    accountId: "account",
    accessKeyId: "key-id",
    secretAccessKey: "secret",
    bucket: "photos-bucket",
    now: () => clock,
  });
  const fileKey = photoFileKey(newStorageKey(), "large");

  it("locks an upload link to the file, its type and its size, for 10 minutes", async () => {
    const { url, headers } = await r2.signUpload(fileKey, 12345);
    const link = new URL(url);
    expect(link.origin).toBe("https://account.r2.cloudflarestorage.com");
    expect(link.pathname).toBe(`/photos-bucket/${fileKey}`);
    expect(link.searchParams.get("X-Amz-Expires")).toBe("600");
    expect(link.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
    expect(link.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
    expect(headers).toEqual({ "content-type": "image/jpeg" });

    const otherSize = new URL((await r2.signUpload(fileKey, 12346)).url);
    expect(otherSize.searchParams.get("X-Amz-Signature")).not.toBe(
      link.searchParams.get("X-Amz-Signature"),
    );
  });

  it("keeps a viewing link the same within the hour, valid for two hours from its start", async () => {
    const first = new URL(await r2.signDownload(fileKey));
    expect(first.searchParams.get("X-Amz-Date")).toBe("20261207T100000Z");
    expect(first.searchParams.get("X-Amz-Expires")).toBe("7200");

    clock += 30 * 60 * 1000;
    expect(await r2.signDownload(fileKey)).toBe(first.toString());
    clock += 30 * 60 * 1000;
    expect(await r2.signDownload(fileKey)).not.toBe(first.toString());
  });
});

describe("R2 photo storage writes", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // R2 refuses a body without a length (411), which a stream body would be
  it("sends a file as bytes of a known length, signed for the bucket", async () => {
    const sent: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit) => {
      sent.push({ url: url.toString(), init });
      return new Response(null, { status: 200 });
    });
    const r2 = createR2Storage({
      accountId: "account",
      accessKeyId: "key-id",
      secretAccessKey: "secret",
      bucket: "photos-bucket",
    });
    const fileKey = photoFileKey(newStorageKey(), "thumb");

    await r2.putFile(fileKey, new Uint8Array([1, 2, 3]));

    expect(sent).toHaveLength(1);
    const [{ url, init }] = sent as [(typeof sent)[number]];
    expect(url).toBe(`https://account.r2.cloudflarestorage.com/photos-bucket/${fileKey}`);
    expect(init.method).toBe("PUT");
    expect(init.body).toEqual(new Uint8Array([1, 2, 3]));
    const headers = new Headers(init.headers);
    expect(headers.get("authorization")).toContain("AWS4-HMAC-SHA256");
    expect(headers.get("content-type")).toBe("image/jpeg");
  });

  it("fails when the bucket refuses the file", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 411 }));
    const r2 = createR2Storage({
      accountId: "account",
      accessKeyId: "key-id",
      secretAccessKey: "secret",
      bucket: "photos-bucket",
    });

    await expect(
      r2.putFile(photoFileKey(newStorageKey(), "thumb"), new Uint8Array([1])),
    ).rejects.toThrow("411");
  });
});
