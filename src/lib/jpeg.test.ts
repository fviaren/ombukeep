import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { commentSegment, exifSegment, jpegBytes } from "@/test/jpeg-bytes";
import { jpegInfo, withoutJpegMetadata } from "./jpeg";

describe("JPEG checks", () => {
  it("reads the size of a clean JPEG", () => {
    expect(jpegInfo(jpegBytes({ width: 1600, height: 1200 }))).toEqual({
      width: 1600,
      height: 1200,
      hasMetadata: false,
    });
  });

  it("reads a real photo, as the browser and demo seed make them", () => {
    const photo = readFileSync(
      join(process.cwd(), "demo/photos/life-with-fluffy/nap-champion-1.jpg"),
    );
    const info = jpegInfo(new Uint8Array(photo));
    expect(info?.hasMetadata).toBe(false);
    expect(info?.width).toBeGreaterThan(0);
    expect(info?.height).toBeGreaterThan(0);
  });

  it("notices EXIF and comments", () => {
    const withExif = jpegBytes({ extra: [exifSegment({ original: "2022:05:13 10:00:00" })] });
    expect(jpegInfo(withExif)?.hasMetadata).toBe(true);
    expect(jpegInfo(jpegBytes({ extra: [commentSegment("hello")] }))?.hasMetadata).toBe(true);
  });

  it("refuses what isn't a JPEG, or is cut off before the image", () => {
    expect(jpegInfo(new TextEncoder().encode("<svg></svg>"))).toBeNull();
    expect(jpegInfo(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    expect(jpegInfo(jpegBytes().subarray(0, 12))).toBeNull();
  });

  it("drops metadata segments and keeps the image", () => {
    const clean = jpegBytes({ width: 640, height: 480 });
    const messy = jpegBytes({
      width: 640,
      height: 480,
      extra: [exifSegment({ original: "2022:05:13 10:00:00" }), commentSegment("secret")],
    });
    const stripped = withoutJpegMetadata(messy);
    expect(stripped).toEqual(clean);
    expect(stripped && jpegInfo(stripped)).toEqual({ width: 640, height: 480, hasMetadata: false });
  });
});
