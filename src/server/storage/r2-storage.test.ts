import { describe, expect, it } from "vitest";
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
