import type { PartUpload } from "@/server/media/video-uploads";

// Sends a video in parts, so a dropped connection only repeats one of them
// (ADR 0006). The server says which parts are still missing, with new links.

const partsAtOnce = 3;
// Links last ten minutes; a part started later than this could outlive its own
const linksGoStaleAfterMs = 7 * 60 * 1000;
const maxRoundsWithoutProgress = 5;

type SendParts = {
  parts: readonly PartUpload[];
  send: (part: PartUpload, onProgress: (sent: number) => void) => Promise<boolean>;
  // Null when the server no longer knows this upload
  renew: () => Promise<readonly PartUpload[] | null>;
  onProgress: (sentBytes: number) => void;
  wait: (ms: number) => Promise<void>;
  isCancelled: () => boolean;
  now?: () => number;
};

export const sendParts = async ({
  parts: firstParts,
  send,
  renew,
  onProgress,
  wait,
  isCancelled,
  now = Date.now,
}: SendParts): Promise<boolean> => {
  const total = firstParts.reduce((sum, part) => sum + part.bytes, 0);
  let missing = firstParts;
  let roundsWithoutProgress = 0;

  while (missing.length > 0) {
    const missingBytes = missing.reduce((sum, part) => sum + part.bytes, 0);
    const linksFrom = now();
    const queue = [...missing];
    const sent = new Map<number, number>();
    let arrived = 0;
    let hasFailed = false;

    const work = async () => {
      while (!hasFailed && !isCancelled() && now() - linksFrom < linksGoStaleAfterMs) {
        const part = queue.shift();
        if (!part) return;
        const isThere = await send(part, (bytes) => {
          sent.set(part.number, bytes);
          const inThisRound = [...sent.values()].reduce((sum, value) => sum + value, 0);
          onProgress(total - missingBytes + inThisRound);
        });
        if (isThere) arrived += 1;
        else hasFailed = true;
      }
    };
    await Promise.all(Array.from({ length: partsAtOnce }, work));

    if (isCancelled()) return false;
    if (arrived === missing.length) return true;
    roundsWithoutProgress = arrived > 0 ? 0 : roundsWithoutProgress + 1;
    if (roundsWithoutProgress >= maxRoundsWithoutProgress) return false;
    // 1, 2, 4, then 8 seconds, for a connection that comes and goes
    if (hasFailed) await wait(1000 * 2 ** roundsWithoutProgress);
    if (isCancelled()) return false;

    const renewed = await renew().catch(() => missing);
    if (!renewed) return false;
    missing = renewed;
  }
  return true;
};
