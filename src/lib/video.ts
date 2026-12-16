// Video limits (ADR 0006, ADR 0021). Shared by the server checks and, later,
// the upload screen, so both agree.

export const maxVideoDurationMs = 10 * 60 * 1000;

// Videos are uploaded in parts of this size, so a dropped connection only
// repeats one of them. R2 takes parts of 5 MB or more, all the same size
// except the last.
export const videoPartBytes = 8 * 1024 * 1024;

// Conversion aims for about 2.5 Mbit/s of video plus sound (ADR 0006). Half
// as much again leaves room for busy scenes, and the fixed part for the
// file's index in very short videos.
const maxBytesPerSecond = 500_000;
const spareBytes = 2 * 1024 * 1024;

export const maxVideoBytes = (durationMs: number) =>
  Math.ceil((durationMs / 1000) * maxBytesPerSecond) + spareBytes;

// The size of each part of a file, in order
export const videoPartSizes = (bytes: number): number[] =>
  Array.from({ length: Math.ceil(bytes / videoPartBytes) }, (_, index) =>
    Math.min(videoPartBytes, bytes - index * videoPartBytes),
  );
