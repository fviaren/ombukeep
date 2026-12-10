import { describe, expect, it } from "vitest";
import { exifSegment, jpegBytes } from "@/test/jpeg-bytes";
import { readCaptureDate } from "./capture-date";

const withExif = (options: Parameters<typeof exifSegment>[0]) =>
  jpegBytes({ extra: [exifSegment(options)] });

describe("reading the capture date", () => {
  it("reads the date the photo was taken", () => {
    expect(readCaptureDate(withExif({ original: "2022:05:13 14:03:22" }))).toBe("2022-05-13");
  });

  it("reads big-endian EXIF too", () => {
    expect(
      readCaptureDate(withExif({ original: "2021:12:31 23:59:59", littleEndian: false })),
    ).toBe("2021-12-31");
  });

  it("prefers the original date and falls back to the file's date", () => {
    expect(
      readCaptureDate(
        withExif({ original: "2022:05:13 10:00:00", modified: "2024:01:02 10:00:00" }),
      ),
    ).toBe("2022-05-13");
    expect(readCaptureDate(withExif({ modified: "2024:01:02 10:00:00" }))).toBe("2024-01-02");
  });

  it("gives no date when there isn't one or it isn't real", () => {
    expect(readCaptureDate(jpegBytes())).toBeNull();
    expect(readCaptureDate(withExif({}))).toBeNull();
    expect(readCaptureDate(withExif({ original: "0000:00:00 00:00:00" }))).toBeNull();
    expect(readCaptureDate(withExif({ original: "2022:02:30 10:00:00" }))).toBeNull();
    expect(readCaptureDate(withExif({ original: "yesterday" }))).toBeNull();
  });

  it("gives no date for damaged data instead of failing", () => {
    const damaged = withExif({ original: "2022:05:13 10:00:00" });
    // Points the first directory far outside the block
    damaged.set([0xff, 0xff, 0xff, 0x7f], 2 + 18 + 4 + 6 + 4);
    expect(readCaptureDate(damaged)).toBeNull();
    expect(readCaptureDate(damaged.subarray(0, 40))).toBeNull();
    expect(readCaptureDate(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});
