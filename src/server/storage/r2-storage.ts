import "server-only";
import { AwsClient, AwsV4Signer } from "aws4fetch";
import { isVideoFileKey } from "./photo-files";
import type { PhotoStorage, UploadedPart } from "./photo-storage";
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
    query: Record<string, string> = {},
  ) => {
    const url = new URL(`${objectUrl(fileKey)}?${new URLSearchParams(query)}`);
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

  // Sends a body as it is, not as the signed Request: a Request's body is a
  // stream, which goes out without a length, and R2 refuses that (411)
  const send = async (
    method: "PUT" | "POST",
    url: string,
    contentType: string,
    body: Uint8Array<ArrayBuffer> | string,
  ) => {
    const signed = await client.sign(url, {
      method,
      headers: { "content-type": contentType },
      body,
    });
    return fetch(signed.url, { method, headers: signed.headers, body });
  };

  const readXml = async (url: string) => {
    const response = await client.fetch(url);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Storage list failed: ${response.status}`);
    return response.text();
  };

  const bucketUrl = `https://${accountId}.r2.cloudflarestorage.com/${bucket}`;

  // Uploads in parts that were never completed, for files that start with a
  // prefix. One answer holds up to 1000, far more than are ever open here;
  // the daily cleanup would reach the rest the next day.
  const listOpenUploads = async (prefix: string) => {
    const query = new URLSearchParams({ uploads: "", prefix });
    const xml = await readXml(`${bucketUrl}?${query}`);
    return xmlElements(xml ?? "", "Upload").map((upload) => ({
      fileKey: xmlValue(upload, "Key"),
      uploadId: xmlValue(upload, "UploadId"),
      openedAt: new Date(xmlValue(upload, "Initiated")),
    }));
  };

  const uploadUrl = (fileKey: string, uploadId: string) =>
    `${objectUrl(fileKey)}?${new URLSearchParams({ uploadId })}`;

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
      const response = await send(
        "PUT",
        objectUrl(fileKey),
        isVideoFileKey(fileKey) ? "video/mp4" : "image/jpeg",
        new Uint8Array(bytes),
      );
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
    fileSize: async (fileKey) => {
      const response = await client.fetch(objectUrl(fileKey), { method: "HEAD" });
      if (response.status === 404) return null;
      const length = response.headers.get("content-length");
      if (!response.ok || length === null) {
        throw new Error(`Storage size check failed: ${response.status}`);
      }
      return Number(length);
    },
    startParts: async (fileKey) => {
      const response = await send("POST", `${objectUrl(fileKey)}?uploads=`, "video/mp4", "");
      if (!response.ok) throw new Error(`Storage upload not opened: ${response.status}`);
    },
    findParts: async (fileKey) => {
      const upload = (await listOpenUploads(fileKey)).find((open) => open.fileKey === fileKey);
      if (!upload) return null;
      const xml = await readXml(uploadUrl(fileKey, upload.uploadId));
      if (xml === null) return null;
      const parts = xmlElements(xml, "Part").map((part): UploadedPart => ({
        number: Number(xmlValue(part, "PartNumber")),
        bytes: Number(xmlValue(part, "Size")),
        etag: xmlValue(part, "ETag"),
      }));
      return {
        uploadId: upload.uploadId,
        parts: parts.sort((a, b) => a.number - b.number),
      };
    },
    signPart: async (fileKey, uploadId, partNumber, bytes) => ({
      url: await presign(
        "PUT",
        fileKey,
        { start: now(), seconds: uploadLinkSeconds },
        { "content-length": String(bytes) },
        { partNumber: String(partNumber), uploadId },
      ),
      headers: {},
    }),
    completeParts: async (fileKey, { uploadId, parts }) => {
      const list = parts
        .map(
          ({ number, etag }) =>
            `<Part><PartNumber>${number}</PartNumber><ETag>${escapeXml(etag)}</ETag></Part>`,
        )
        .join("");
      const response = await send(
        "POST",
        uploadUrl(fileKey, uploadId),
        "application/xml",
        `<CompleteMultipartUpload>${list}</CompleteMultipartUpload>`,
      );
      // S3's API can report a failure inside a successful answer
      if (!response.ok || (await response.text()).includes("<Error>")) {
        throw new Error(`Storage upload not completed: ${response.status}`);
      }
    },
    cancelUnfinishedParts: async (openedBefore) => {
      const old = (await listOpenUploads("photos/")).filter(
        ({ openedAt }) => openedAt < openedBefore,
      );
      const responses = await Promise.all(
        old.map(({ fileKey, uploadId }) =>
          client.fetch(uploadUrl(fileKey, uploadId), { method: "DELETE" }),
        ),
      );
      const failed = responses.find((response) => !response.ok && response.status !== 404);
      if (failed) throw new Error(`Storage upload not cancelled: ${failed.status}`);
      return old.length;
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

// R2 answers lists in XML. Its elements here have no attributes and never
// contain one of the same name, so finding their tags is enough.
const xmlElements = (xml: string, name: string) =>
  [...xml.matchAll(new RegExp(`<${name}>(.*?)</${name}>`, "gs"))].map((match) => match[1]!);

const xmlValue = (xml: string, name: string) => {
  const [value] = xmlElements(xml, name);
  if (value === undefined) throw new Error(`Storage answer has no ${name}`);
  return value
    .replace(/&quot;|&#34;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
};

const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// 20261207T010000Z, the date format signatures use
const toAmzDate = (time: number) => new Date(time).toISOString().replace(/[:-]|\.\d{3}/g, "");
