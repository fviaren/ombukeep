import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, open, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";
import { photoFileKeySchema } from "./photo-files";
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
  // Only paths that passed photoFileKeySchema get here, so they stay in dir
  const pathOf = (fileKey: string) => join(dir, ...fileKey.split("/"));

  const sign = (method: "PUT" | "GET", fileKey: string, expires: number, bytes: number | null) =>
    createHmac("sha256", secret)
      .update([method, fileKey, String(expires), String(bytes ?? "")].join("\n"))
      .digest("base64url");

  const linkTo = (fileKey: string, query: Record<string, string>) =>
    `${localStorageRoute}/${fileKey}?${new URLSearchParams(query).toString()}`;

  const storage: PhotoStorage = {
    signUpload: async (fileKey, bytes) => {
      const expires = Math.floor(now() / 1000) + uploadLinkSeconds;
      const signature = sign("PUT", fileKey, expires, bytes);
      return {
        url: linkTo(fileKey, { expires: String(expires), bytes: String(bytes), signature }),
        headers: { "content-type": "image/jpeg" },
      };
    },
    signDownload: async (fileKey) => {
      const expires = downloadLinkWindow(now()).expires / 1000;
      return linkTo(fileKey, {
        expires: String(expires),
        signature: sign("GET", fileKey, expires, null),
      });
    },
    putFile: async (fileKey, bytes) => {
      const path = pathOf(photoFileKeySchema.parse(fileKey));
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
    deleteFiles: async (fileKeys) => {
      await Promise.all(fileKeys.map((fileKey) => rm(pathOf(fileKey), { force: true })));
    },
  };

  const hasValidSignature = (
    method: "PUT" | "GET",
    fileKey: string,
    query: { expires: number; signature: string; bytes?: number },
  ) => {
    if (query.expires * 1000 < now()) return false;
    const expected = Buffer.from(sign(method, fileKey, query.expires, query.bytes ?? null));
    const given = Buffer.from(query.signature);
    return given.length === expected.length && timingSafeEqual(given, expected);
  };

  // PUT /api/dev-storage/<file key>: stores the file if the link is valid and
  // the upload is the JPEG of the exact size it was signed for
  const handleUpload = async (request: Request, fileKey: string) => {
    const key = photoFileKeySchema.safeParse(fileKey);
    const query = uploadQuerySchema.safeParse(queryOf(request));
    if (!key.success || !query.success || !hasValidSignature("PUT", key.data, query.data)) {
      return forbidden();
    }
    if (request.headers.get("content-type") !== "image/jpeg") return forbidden();
    const body = new Uint8Array(await request.arrayBuffer());
    if (body.length !== query.data.bytes) return forbidden();

    const path = pathOf(key.data);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
    return new Response(null, { status: 200 });
  };

  // GET /api/dev-storage/<file key>: serves the file if the link is valid
  const handleDownload = async (request: Request, fileKey: string) => {
    const key = photoFileKeySchema.safeParse(fileKey);
    const query = downloadQuerySchema.safeParse(queryOf(request));
    if (!key.success || !query.success || !hasValidSignature("GET", key.data, query.data)) {
      return forbidden();
    }
    const body = await readFile(pathOf(key.data)).catch(() => null);
    if (!body) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(body), {
      headers: {
        "content-type": "image/jpeg",
        "cache-control": "private, max-age=3600",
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

const uploadQuerySchema = downloadQuerySchema.extend({
  bytes: z.coerce.number().int().positive(),
});

const queryOf = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);

const forbidden = () => new Response(null, { status: 403 });
