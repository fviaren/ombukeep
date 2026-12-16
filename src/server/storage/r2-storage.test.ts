import { afterEach, describe, expect, it, vi } from "vitest";
import { newStorageKey, photoFileKey, videoFileKey } from "./photo-files";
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

describe("R2 video uploads in parts", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const r2 = createR2Storage({
    accountId: "account",
    accessKeyId: "key-id",
    secretAccessKey: "secret",
    bucket: "photos-bucket",
  });
  const bucketUrl = "https://account.r2.cloudflarestorage.com/photos-bucket";
  const fileKey = videoFileKey(newStorageKey());

  type Sent = { method: string; url: URL; body: string };

  // Answers each request from its method and address, and remembers them
  const answer = (respond: (request: Sent) => Response) => {
    const sent: Sent[] = [];
    vi.stubGlobal("fetch", async (input: Request | string | URL, init?: RequestInit) => {
      const isRequest = input instanceof Request;
      const request = {
        method: isRequest ? input.method : (init?.method ?? "GET"),
        url: new URL(isRequest ? input.url : input.toString()),
        body: typeof init?.body === "string" ? init.body : "",
      };
      sent.push(request);
      return respond(request);
    });
    return sent;
  };

  const openUploads = (...uploads: { key: string; id: string; opened: string }[]) =>
    `<?xml version="1.0"?><ListMultipartUploadsResult><Bucket>photos-bucket</Bucket>${uploads
      .map(
        ({ key, id, opened }) =>
          `<Upload><Key>${key}</Key><UploadId>${id}</UploadId><Initiated>${opened}</Initiated></Upload>`,
      )
      .join("")}</ListMultipartUploadsResult>`;

  it("locks a part's link to its upload, number and size", async () => {
    const { url, headers } = await r2.signPart(fileKey, "upload/1+a=", 3, 5000);
    const link = new URL(url);
    expect(link.origin + link.pathname).toBe(`${bucketUrl}/${fileKey}`);
    expect(link.searchParams.get("uploadId")).toBe("upload/1+a=");
    expect(link.searchParams.get("partNumber")).toBe("3");
    expect(link.searchParams.get("X-Amz-Expires")).toBe("600");
    expect(link.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;host");
    expect(headers).toEqual({});
  });

  it("opens an upload for the video", async () => {
    const sent = answer(() => new Response("<InitiateMultipartUploadResult/>"));
    await r2.startParts(fileKey);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ method: "POST" });
    expect(sent[0]!.url.href).toBe(`${bucketUrl}/${fileKey}?uploads=`);
  });

  it("reads the parts that arrived, in order, and joins them", async () => {
    const sent = answer(({ method, url }) => {
      if (method === "POST") return new Response("<CompleteMultipartUploadResult/>");
      if (url.searchParams.has("uploads")) {
        return new Response(
          openUploads({ key: fileKey, id: "up&amp;1", opened: "2026-12-15T10:00:00.000Z" }),
        );
      }
      return new Response(
        `<ListPartsResult><UploadId>up&amp;1</UploadId>
          <Part><PartNumber>2</PartNumber><ETag>&quot;b&quot;</ETag><Size>20</Size></Part>
          <Part><PartNumber>1</PartNumber><ETag>"a"</ETag><Size>100</Size></Part>
        </ListPartsResult>`,
      );
    });

    const upload = await r2.findParts(fileKey);
    expect(upload).toEqual({
      uploadId: "up&1",
      parts: [
        { number: 1, bytes: 100, etag: '"a"' },
        { number: 2, bytes: 20, etag: '"b"' },
      ],
    });

    await r2.completeParts(fileKey, upload!);
    const joined = sent.at(-1)!;
    expect(joined.url.searchParams.get("uploadId")).toBe("up&1");
    expect(joined.body).toBe(
      "<CompleteMultipartUpload>" +
        "<Part><PartNumber>1</PartNumber><ETag>&quot;a&quot;</ETag></Part>" +
        "<Part><PartNumber>2</PartNumber><ETag>&quot;b&quot;</ETag></Part>" +
        "</CompleteMultipartUpload>",
    );
  });

  it("finds nothing when no upload is open for the file", async () => {
    answer(() => new Response(openUploads()));
    expect(await r2.findParts(fileKey)).toBeNull();
  });

  it("notices a failure inside a successful answer", async () => {
    answer(() => new Response("<Error><Code>InternalError</Code></Error>"));
    await expect(r2.completeParts(fileKey, { uploadId: "up", parts: [] })).rejects.toThrow(
      "not completed",
    );
  });

  it("cancels only the uploads opened before the moment given", async () => {
    const sent = answer(({ method }) =>
      method === "DELETE"
        ? new Response(null, { status: 204 })
        : new Response(
            openUploads(
              { key: fileKey, id: "old", opened: "2026-12-13T10:00:00.000Z" },
              { key: fileKey, id: "new", opened: "2026-12-15T09:00:00.000Z" },
            ),
          ),
    );
    expect(await r2.cancelUnfinishedParts(new Date("2026-12-14T10:00:00Z"))).toBe(1);
    const cancelled = sent.filter(({ method }) => method === "DELETE");
    expect(cancelled.map(({ url }) => url.searchParams.get("uploadId"))).toEqual(["old"]);
  });

  it("fails when R2 doesn't allow the list, so the cleanup reports it", async () => {
    answer(() => new Response(null, { status: 403 }));
    await expect(r2.cancelUnfinishedParts(new Date())).rejects.toThrow("403");
  });

  it("reads a file's size", async () => {
    answer(({ url }) =>
      url.pathname.endsWith("video.mp4")
        ? new Response(null, { headers: { "content-length": "1234" } })
        : new Response(null, { status: 404 }),
    );
    expect(await r2.fileSize(fileKey)).toBe(1234);
    expect(await r2.fileSize(photoFileKey(newStorageKey(), "large"))).toBeNull();
  });
});
