import "server-only";

// Everything the app needs from file storage (ADR 0013, ADR 0016). R2 in
// production, a folder on disk in development and tests; the browser follows
// the same signed-link flow with both.
export type PhotoStorage = {
  // A link the browser PUTs one JPEG to, with these headers. It's locked to
  // that file, its type and its exact size, and expires after 10 minutes.
  signUpload: (fileKey: string, bytes: number) => Promise<SignedUpload>;
  // A link to view a file. Only called after the access check (ADR 0013).
  signDownload: (fileKey: string) => Promise<string>;
  // Stores a JPEG the server has itself, such as a demo photo (ADR 0014).
  // Everything people add goes through signUpload instead.
  putFile: (fileKey: string, bytes: Uint8Array) => Promise<void>;
  // The first bytes of a file, to check it without downloading all of it.
  // Null when there's no such file.
  readStart: (fileKey: string, length: number) => Promise<Uint8Array | null>;
  // A file's size in bytes, or null when there's no such file
  fileSize: (fileKey: string) => Promise<number | null>;
  // Videos are uploaded in parts (ADR 0006). This opens an upload for one
  // file; nothing is stored under its name until completeParts.
  startParts: (fileKey: string) => Promise<void>;
  // The upload open for a file and the parts that arrived, as storage itself
  // reports them. Null when there's none.
  findParts: (fileKey: string) => Promise<OpenUpload | null>;
  // A link the browser PUTs one part to, locked to the file, the part and its
  // exact size. Parts are numbered from 1.
  signPart: (
    fileKey: string,
    uploadId: string,
    partNumber: number,
    bytes: number,
  ) => Promise<SignedUpload>;
  // Joins the parts into the file
  completeParts: (fileKey: string, upload: OpenUpload) => Promise<void>;
  // Cancels uploads opened before a moment and removes their parts. Returns
  // how many there were.
  cancelUnfinishedParts: (openedBefore: Date) => Promise<number>;
  // Deletes the files; missing ones count as deleted. Throws when storage
  // can't be reached, so the caller can retry later.
  deleteFiles: (fileKeys: readonly string[]) => Promise<void>;
};

export type UploadedPart = { number: number; bytes: number; etag: string };

// Parts are in order
export type OpenUpload = { uploadId: string; parts: readonly UploadedPart[] };

export type SignedUpload = { url: string; headers: Record<string, string> };

export const uploadLinkSeconds = 10 * 60;

const hourMs = 60 * 60 * 1000;

// Viewing links start at the top of the hour and last two hours, so the same
// photo keeps the same link (and stays in the browser's cache) for an hour,
// and every link is valid for at least another hour (ADR 0005)
export const downloadLinkWindow = (now: number) => {
  const start = Math.floor(now / hourMs) * hourMs;
  return { start, expires: start + 2 * hourMs, seconds: (2 * hourMs) / 1000 };
};
