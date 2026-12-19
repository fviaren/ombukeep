import { describe, expect, it } from "vitest";
import { countByKind, itemCountLabel } from "./media";
import { formatDuration, spokenDuration } from "./video";

describe("a video's length", () => {
  it.each([
    [300, "0:01", "1 second"],
    [48_200, "0:48", "48 seconds"],
    [59_700, "1:00", "1 minute"],
    [61_000, "1:01", "1 minute 1 second"],
    [83_000, "1:23", "1 minute 23 seconds"],
    [600_000, "10:00", "10 minutes"],
  ])("reads %d ms as %s and %s", (durationMs, shown, spoken) => {
    expect(formatDuration(durationMs)).toBe(shown);
    expect(spokenDuration(durationMs)).toBe(spoken);
  });
});

describe("what a page holds", () => {
  it.each([
    [{ photos: 0, videos: 0 }, null],
    [{ photos: 1, videos: 0 }, "1 photo"],
    [{ photos: 0, videos: 2 }, "2 videos"],
    [{ photos: 3, videos: 1 }, "3 photos · 1 video"],
  ])("labels %o as %s", (counts, label) => {
    expect(itemCountLabel(counts)).toBe(label);
  });

  it("counts photos and videos apart", () => {
    expect(countByKind([{ kind: "photo" }, { kind: "video" }, { kind: "photo" }])).toEqual({
      photos: 2,
      videos: 1,
    });
  });
});
