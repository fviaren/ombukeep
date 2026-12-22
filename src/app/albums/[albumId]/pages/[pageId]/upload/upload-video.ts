import type { UploadProblem } from "@/content/uploads";
import { photoSizes } from "@/lib/photo";
import {
  cancelVideoUploadAction,
  finishVideoUploadAction,
  renewVideoUploadAction,
  startVideoUploadAction,
} from "./actions";
import type { ConvertResult } from "./convert-video";
import type { ConvertMessage } from "./convert-video.worker";
import { sendFile } from "./send-file";
import { sendParts } from "./send-parts";
import { posterFromPlayer } from "./video-poster";

export type VideoStep =
  { status: "converting" | "uploading"; progress: number } | { status: "checking" };

type UploadVideo = {
  albumId: string;
  pageId: string;
  file: File;
  signal: AbortSignal;
  onStep: (step: VideoStep) => void;
};

type UploadVideoResult =
  { status: "done" | "cancelled" } | { status: "failed"; problem: UploadProblem };

const failed = (problem: UploadProblem) => ({ status: "failed", problem }) as const;

// Null when cancelled
const convert = (file: File, signal: AbortSignal, onProgress: (percent: number) => void) =>
  new Promise<ConvertResult | null>((resolve) => {
    const worker = new Worker(new URL("./convert-video.worker.ts", import.meta.url), {
      type: "module",
    });
    const end = (result: ConvertResult | null) => {
      worker.terminate();
      resolve(result);
    };
    worker.addEventListener("message", ({ data }: MessageEvent<ConvertMessage>) => {
      if (data.type === "progress") onProgress(data.percent);
      else end(data.result);
    });
    worker.addEventListener("error", () => end({ status: "cannot-convert" }));
    signal.addEventListener("abort", () => end(null), { once: true });
    worker.postMessage(file);
  });

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// A short break in the connection shouldn't undo a long conversion
const withRetries = async <Result>(run: () => Promise<Result>, tries = 4): Promise<Result> => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      if (attempt === tries) throw error;
      await wait(1000 * 2 ** attempt);
    }
  }
};

const sendPoster = async (...[link, body, options]: Parameters<typeof sendFile>) => {
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    if (await sendFile(link, body, options)) return true;
    if (options?.signal?.aborted) return false;
    await wait(1000 * attempt);
  }
  return false;
};

// Converts a video and uploads it in parts, with its poster (ADR 0006)
export const uploadVideo = async ({
  albumId,
  pageId,
  file,
  signal,
  onStep,
}: UploadVideo): Promise<UploadVideoResult> => {
  onStep({ status: "converting", progress: 0 });
  const converted = await convert(file, signal, (progress) =>
    onStep({ status: "converting", progress }),
  );
  if (!converted) return { status: "cancelled" };
  if (converted.status !== "converted") return failed(converted.status);
  const { video } = converted;
  const poster = video.poster ?? (await posterFromPlayer(video));
  if (signal.aborted) return { status: "cancelled" };
  if (!poster) return failed("cannot-convert");

  onStep({ status: "uploading", progress: 0 });
  const started = await withRetries(() =>
    startVideoUploadAction(albumId, pageId, {
      width: video.width,
      height: video.height,
      durationMs: video.durationMs,
      takenOn: video.takenOn,
      posterBytes: {
        thumb: poster.thumb.size,
        medium: poster.medium.size,
        large: poster.large.size,
      },
      videoBytes: video.file.size,
    }),
  );
  if (started.status === "page-full" || started.status === "over-quota") {
    return failed(started.status);
  }
  if (started.status !== "started") return failed("failed");
  const { itemId } = started;

  const sendAll = async () => {
    const posterSent = await Promise.all(
      photoSizes.map((size) => sendPoster(started.poster[size], poster[size], { signal })),
    );
    if (!posterSent.every(Boolean)) return false;

    const renew = async () => {
      const renewed = await renewVideoUploadAction(albumId, itemId, video.file.size);
      return renewed.status === "renewed" ? renewed.parts : null;
    };
    const partsSent = await sendParts({
      parts: started.parts,
      send: (part, onProgress) =>
        sendFile(part, video.file.slice(part.start, part.start + part.bytes), {
          onProgress,
          signal,
        }),
      renew,
      onProgress: (sent) =>
        onStep({
          status: "uploading",
          progress: Math.min(99, Math.floor((sent / video.file.size) * 100)),
        }),
      wait,
      isCancelled: () => signal.aborted,
    });
    if (!partsSent) return false;

    onStep({ status: "checking" });
    let lostAnAnswer = false;
    const finished = await withRetries(async () => {
      try {
        return await finishVideoUploadAction(albumId, pageId, itemId);
      } catch (error) {
        lostAnAnswer = true;
        throw error;
      }
    });
    // The server only finishes a video once, so after a lost answer this
    // means the first try had worked
    return finished.status === "ready" || (finished.status === "not-found" && lostAnAnswer);
  };

  if (await sendAll().catch(() => false)) return { status: "done" };
  // Frees the storage it was going to take; the daily cleanup is the fallback
  await cancelVideoUploadAction(albumId, itemId).catch(() => undefined);
  return signal.aborted ? { status: "cancelled" } : failed("failed");
};
