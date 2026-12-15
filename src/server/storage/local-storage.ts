import "server-only";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  appendFile,
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { z } from "zod";
import { isVideoFileKey, mediaFileKeySchema } from "./photo-files";
import type { PhotoStorage } from "./photo-storage";
import { downloadLinkWindow, uploadLinkSeconds } from "./photo-storage";

// Stands in for R2 in development and tests (ADR 0013): files in a folder,
// and links signed like R2's, checked by the development-only routes in
// src/app/api/dev-storage.
export const localStorageRoute = "/api/dev-storage";

type LocalStorageOptions = {
  dir: string;
  secret: string;
  now?: () => number;
};

export const createLocalStorage = ({ dir, secret, now = Date.now }: LocalStorageOptions) => {
  // Only paths that passed mediaFileKeySchema get here, so they stay in dir
  const pathOf = (fileKey: string) => join(dir, ...fileKey.split("/"));

  // Parts wait in a folder next to the file they'll become, one folder per
  // upload, named after when it was opened
  const partsDirOf = (fileKey: string) => `${pathOf(fileKey)}.parts`;
  const partPathOf = (fileKey: string, { uploadId, partNumber }: PartQuery) =>
    join(partsDirOf(fileKey), uploadId, String(partNumber));

  const sign = (
    method: "PUT" | "GET",
    fileKey: string,
    { expires, bytes, part }: { expires: number; bytes?: number; part?: PartQuery },
  ) =>
    createHmac("sha256", secret)
      .update(
        [method, fileKey, expires, bytes ?? "", part?.uploadId ?? "", part?.partNumber ?? ""].join(
          "\n",
        ),
      )
      .digest("base64url");

  const linkTo = (fileKey: string, query: Record<string, string>) =>
    `${localStorageRoute}/${fileKey}?${new URLSearchParams(query).toString()}`;

  const storage: PhotoStorage = {
    signUpload: async (fileKey, bytes) => {
      const expires = Math.floor(now() / 1000) + uploadLinkSeconds;
      const signature = sign("PUT", fileKey, { expires, bytes });
      return {
        url: linkTo(fileKey, { expires: String(expires), bytes: String(bytes), signature }),
        headers: { "content-type": "image/jpeg" },
      };
    },
    signDownload: async (fileKey) => {
      const expires = downloadLinkWindow(now()).expires / 1000;
      return linkTo(fileKey, {
        expires: String(expires),
        signature: sign("GET", fileKey, { expires }),
      });
    },
    putFile: async (fileKey, bytes) => {
      const path = pathOf(mediaFileKeySchema.parse(fileKey));
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, bytes);
    },
    readStart: async (fileKey, length) => {
      const file = await open(pathOf(fileKey)).catch(() => null);
      if (!file) return null;
      try {
        const buffer = Buffer.alloc(length);
        const { bytesRead } = await file.read(buffer, 0, length, 0);
        return new Uint8Array(buffer.subarray(0, bytesRead));
      } finally {
        await file.close();
      }
    },
    fileSize: async (fileKey) => (await stat(pathOf(fileKey)).catch(() => null))?.size ?? null,
    startParts: async (fileKey) => {
      const uploadId = `${now()}-${randomUUID()}`;
      await mkdir(join(partsDirOf(mediaFileKeySchema.parse(fileKey)), uploadId), {
        recursive: true,
      });
    },
    findParts: async (fileKey) => {
      const [uploadId] = await namesIn(partsDirOf(fileKey));
      if (!uploadId) return null;
      const dirOfUpload = join(partsDirOf(fileKey), uploadId);
      const parts = await Promise.all(
        (await namesIn(dirOfUpload)).map(async (name) => {
          const bytes = await readFile(join(dirOfUpload, name));
          const etag = createHash("md5").update(bytes).digest("hex");
          return { number: Number(name), bytes: bytes.length, etag };
        }),
      );
      return { uploadId, parts: parts.sort((a, b) => a.number - b.number) };
    },
    signPart: async (fileKey, uploadId, partNumber, bytes) => {
      const expires = Math.floor(now() / 1000) + uploadLinkSeconds;
      const part = { uploadId, partNumber };
      return {
        url: linkTo(fileKey, {
          expires: String(expires),
          bytes: String(bytes),
          uploadId,
          partNumber: String(partNumber),
          signature: sign("PUT", fileKey, { expires, bytes, part }),
        }),
        headers: {},
      };
    },
    completeParts: async (fileKey, { uploadId, parts }) => {
      // Joined aside first, so the file never exists half written
      const joined = join(partsDirOf(fileKey), `${uploadId}.joined`);
      await writeFile(joined, "");
      for (const { number: partNumber } of parts) {
        await appendFile(joined, await readFile(partPathOf(fileKey, { uploadId, partNumber })));
      }
      await rename(joined, pathOf(fileKey));
      await rm(partsDirOf(fileKey), { recursive: true, force: true });
    },
    cancelUnfinishedParts: async (openedBefore) => {
      const root = join(dir, "photos");
      const old = (
        await Promise.all(
          (await namesIn(root)).map(async (folder) => {
            const partsDir = join(root, folder, "video.mp4.parts");
            return (await namesIn(partsDir))
              .filter((uploadId) => Number(uploadId.split("-")[0]) < openedBefore.getTime())
              .map((uploadId) => join(partsDir, uploadId));
          }),
        )
      ).flat();
      await Promise.all(old.map((path) => rm(path, { recursive: true, force: true })));
      return old.length;
    },
    deleteFiles: async (fileKeys) => {
      await Promise.all(fileKeys.map((fileKey) => rm(pathOf(fileKey), { force: true })));
    },
  };

  const hasValidSignature = (
    method: "PUT" | "GET",
    fileKey: string,
    query: { expires: number; signature: string; bytes?: number; part?: PartQuery },
  ) => {
    if (query.expires * 1000 < now()) return false;
    const expected = Buffer.from(sign(method, fileKey, query));
    const given = Buffer.from(query.signature);
    return given.length === expected.length && timingSafeEqual(given, expected);
  };

  // PUT /api/dev-storage/<file key>: stores the file, or one part of it, if
  // the link is valid and the upload has the exact size it was signed for
  const handleUpload = async (request: Request, fileKey: string) => {
    const key = mediaFileKeySchema.safeParse(fileKey);
    const query = uploadQuerySchema.safeParse(queryOf(request));
    if (!key.success || !query.success || !hasValidSignature("PUT", key.data, query.data)) {
      return forbidden();
    }
    const { part } = query.data;
    // Only a video comes in parts, and only a JPEG comes whole
    if (isVideoFileKey(key.data) !== Boolean(part)) return forbidden();
    if (!part && request.headers.get("content-type") !== "image/jpeg") return forbidden();
    const body = new Uint8Array(await request.arrayBuffer());
    if (body.length !== query.data.bytes) return forbidden();

    if (part) {
      // The folder is gone when the upload was completed or cancelled
      const path = partPathOf(key.data, part);
      const isStored = await writeFile(path, body).then(
        () => true,
        () => false,
      );
      return new Response(null, { status: isStored ? 200 : 404 });
    }
    const path = pathOf(key.data);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
    return new Response(null, { status: 200 });
  };

  // GET /api/dev-storage/<file key>: serves the file if the link is valid, or
  // the piece of it the player asks for, which is how skipping ahead works
  const handleDownload = async (request: Request, fileKey: string) => {
    const key = mediaFileKeySchema.safeParse(fileKey);
    const query = downloadQuerySchema.safeParse(queryOf(request));
    if (!key.success || !query.success || !hasValidSignature("GET", key.data, query.data)) {
      return forbidden();
    }
    const size = await storage.fileSize(key.data);
    if (size === null) return new Response(null, { status: 404 });
    const headers = {
      "content-type": isVideoFileKey(key.data) ? "video/mp4" : "image/jpeg",
      "cache-control": "private, max-age=3600",
      "accept-ranges": "bytes",
    };
    const range = requestedRange(request.headers.get("range"), size);
    if (range === "unavailable") {
      return new Response(null, {
        status: 416,
        headers: { "content-range": `bytes */${size}` },
      });
    }
    const { start, end } = range ?? { start: 0, end: size - 1 };
    const file = createReadStream(pathOf(key.data), { start, end });
    return new Response(Readable.toWeb(file) as ReadableStream<Uint8Array>, {
      status: range ? 206 : 200,
      headers: {
        ...headers,
        "content-length": String(end - start + 1),
        ...(range && { "content-range": `bytes ${start}-${end}/${size}` }),
      },
    });
  };

  return { storage, handleUpload, handleDownload };
};

export type LocalStorage = ReturnType<typeof createLocalStorage>;

const downloadQuerySchema = z.object({
  expires: z.coerce.number().int().positive(),
  signature: z.string().min(1),
});

const partQuerySchema = z.object({
  // The shape startParts gives, so it can't lead to another folder
  uploadId: z.string().regex(/^\d+-[0-9a-f-]{36}$/),
  partNumber: z.coerce.number().int().positive(),
});

type PartQuery = z.infer<typeof partQuerySchema>;

const uploadQuerySchema = z.union([
  downloadQuerySchema
    .extend({ bytes: z.coerce.number().int().positive() })
    .extend(partQuerySchema.shape)
    .transform(({ uploadId, partNumber, ...query }) => ({
      ...query,
      part: { uploadId, partNumber },
    })),
  downloadQuerySchema
    .extend({ bytes: z.coerce.number().int().positive() })
    .transform((query) => ({ ...query, part: undefined })),
]);

// "bytes=0-99", "bytes=100-" or "bytes=-50" (the last 50). Null for no range,
// or one to ignore, such as several at once; the whole file is sent then.
const requestedRange = (header: string | null, size: number) => {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  if (!match || (!match[1] && !match[2])) return null;
  const isFromEnd = !match[1];
  const start = isFromEnd ? Math.max(0, size - Number(match[2])) : Number(match[1]);
  const end = isFromEnd || !match[2] ? size - 1 : Math.min(Number(match[2]), size - 1);
  return start > end ? "unavailable" : { start, end };
};

const namesIn = (dir: string) => readdir(dir).catch((): string[] => []);

const queryOf = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);

const forbidden = () => new Response(null, { status: 403 });
