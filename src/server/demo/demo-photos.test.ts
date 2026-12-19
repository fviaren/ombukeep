import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const demoDir = join(process.cwd(), "demo");
const photosDir = join(demoDir, "photos");
const testVideosDir = join(demoDir, "test-videos");

const listJpegs = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return listJpegs(path);
    return entry.name.endsWith(".jpg") ? [path] : [];
  });

// The JPEG segments before the image data, as marker bytes (0xE1 for APP1, …).
const segmentMarkers = (bytes: Buffer): number[] => {
  const markers: number[] = [];
  let offset = 2;
  while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1]!;
    if (marker === 0xda) break;
    markers.push(marker);
    offset += 2 + bytes.readUInt16BE(offset + 2);
  }
  return markers;
};

// APP1 holds EXIF (location, dates, device) and XMP, APP2 an ICC profile,
// APP13 Photoshop and IPTC data, COM a free-text comment.
const metadataMarkers = new Set([0xe1, 0xe2, 0xed, 0xfe]);

// The test videos' posters too
const photos = [...listJpegs(photosDir), ...listJpegs(testVideosDir)];

describe("demo photos (ADR 0014)", () => {
  it("exist", () => {
    expect(photos.length).toBeGreaterThan(0);
  });

  it.each(photos.map((path) => [path.slice(demoDir.length + 1), path]))(
    "%s is a JPEG with no metadata",
    (_name, path) => {
      const bytes = readFileSync(path);
      expect(bytes.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
      const found = segmentMarkers(bytes).filter((marker) => metadataMarkers.has(marker));
      expect(found).toEqual([]);
    },
  );
});
