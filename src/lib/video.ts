// Video limits (ADR 0006, ADR 0021). Shared by the server checks and the
// upload screen, so both agree.

export const maxVideoDurationMs = 10 * 60 * 1000;

// Checked on the original file, before it's converted in the browser
export const maxOriginalVideoBytes = 500 * 1024 * 1024;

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

// Where a video's still picture is taken. The very first frame is often black
// or blurred.
export const posterSecond = (durationMs: number) => Math.min(1, durationMs / 2000);

// Rounded to whole seconds, and never shown as nothing
const wholeSeconds = (durationMs: number) => Math.max(1, Math.round(durationMs / 1000));

// "1:23", as players show it
export const formatDuration = (durationMs: number) => {
  const seconds = wholeSeconds(durationMs);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

// "1 minute 23 seconds", for screen readers (ADR 0021)
export const spokenDuration = (durationMs: number) => {
  const total = wholeSeconds(durationMs);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return [
    minutes > 0 && `${minutes} ${minutes === 1 ? "minute" : "minutes"}`,
    seconds > 0 && `${seconds} ${seconds === 1 ? "second" : "seconds"}`,
  ]
    .filter(Boolean)
    .join(" ");
};
