import type { PhotoSize } from "@/lib/photo";
import { posterSecond } from "@/lib/video";
import type { ConvertedVideo } from "./convert-video";
import { drawPhotoSizes } from "./process-photo";

const giveUpAfterMs = 15_000;

const once = (video: HTMLVideoElement, event: "loadeddata" | "seeked") =>
  new Promise<void>((resolve, reject) => {
    video.addEventListener(event, () => resolve(), { once: true });
    video.addEventListener("error", () => reject(new Error("The video can't play")), {
      once: true,
    });
    setTimeout(() => reject(new Error("The video took too long")), giveUpAfterMs);
  });

// A still picture from the browser's own player. Older browsers can play our
// videos but not decode them frame by frame in the worker.
export const posterFromPlayer = async ({
  file,
  width,
  height,
  durationMs,
}: ConvertedVideo): Promise<Record<PhotoSize, Blob> | null> => {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    const loaded = once(video, "loadeddata");
    video.src = url;
    video.load();
    await loaded;
    const moved = once(video, "seeked");
    video.currentTime = posterSecond(durationMs);
    await moved;
    return await drawPhotoSizes(video, { width, height });
  } catch {
    return null;
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
};
