import "server-only";
import { AwsClient, AwsV4Signer } from "aws4fetch";
import type { PhotoStorage } from "./photo-storage";
import { downloadLinkWindow, uploadLinkSeconds } from "./photo-storage";

type R2Options = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  now?: () => number;
};

// R2 speaks the S3 API; aws4fetch signs requests and links for it (ADR 0016)
export const createR2Storage = ({
  accountId,
  accessKeyId,
  secretAccessKey,
  bucket,
  now = Date.now,
}: R2Options): PhotoStorage => {
  const credentials = { accessKeyId, secretAccessKey, service: "s3", region: "auto" };
  const client = new AwsClient({ ...credentials, retries: 2 });
  const objectUrl = (fileKey: string) =>
    `https://${accountId}.r2.cloudflarestorage.com/${bucket}/${fileKey}`;

  // A link with the signature in its query string. Every header given here
  // is signed too, so R2 refuses a request that sends different values.
  const presign = async (
    method: "PUT" | "GET",
    fileKey: string,
    { start, seconds }: { start: number; seconds: number },
    headers: Record<string, string> = {},
  ) => {
    const url = new URL(objectUrl(fileKey));
    url.searchParams.set("X-Amz-Expires", String(seconds));
    const signed = await new AwsV4Signer({
      ...credentials,
      method,
      url: url.toString(),
      headers,
      signQuery: true,
      allHeaders: true,
      datetime: toAmzDate(start),
    }).sign();
    return signed.url.toString();
  };

  return {
    signUpload: async (fileKey, bytes) => {
      const headers = { "content-type": "image/jpeg", "content-length": String(bytes) };
      const url = await presign(
        "PUT",
        fileKey,
        { start: now(), seconds: uploadLinkSeconds },
        headers,
      );
      // The browser sets content-length itself from the file it sends
      return { url, headers: { "content-type": "image/jpeg" } };
    },
    signDownload: (fileKey) => presign("GET", fileKey, downloadLinkWindow(now())),
    putFile: async (fileKey, bytes) => {
      const body = new Uint8Array(bytes);
      const signed = await client.sign(objectUrl(fileKey), {
        method: "PUT",
        headers: { "content-type": "image/jpeg" },
        body,
      });
      // Sent with the bytes themselves, not the signed Request: its body is a
      // stream, which goes out without a length, and R2 refuses that (411)
      const response = await fetch(signed.url, {
        method: "PUT",
        headers: signed.headers,
        body,
      });
      if (!response.ok) throw new Error(`Storage write failed: ${response.status}`);
    },
    readStart: async (fileKey, length) => {
      const response = await client.fetch(objectUrl(fileKey), {
        headers: { range: `bytes=0-${length - 1}` },
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`Storage read failed: ${response.status}`);
      return new Uint8Array(await response.arrayBuffer());
    },
    deleteFiles: async (fileKeys) => {
      const responses = await Promise.all(
        fileKeys.map((fileKey) => client.fetch(objectUrl(fileKey), { method: "DELETE" })),
      );
      const failed = responses.find((response) => !response.ok && response.status !== 404);
      if (failed) throw new Error(`Storage delete failed: ${failed.status}`);
    },
  };
};

// 20261207T010000Z, the date format signatures use
const toAmzDate = (time: number) => new Date(time).toISOString().replace(/[:-]|\.\d{3}/g, "");
