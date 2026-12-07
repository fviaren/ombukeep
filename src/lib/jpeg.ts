// Reads the segments at the start of a JPEG file, without decoding the image.
// Used in the browser to drop any metadata from the files it made, and on the
// server to check stored files (ADR 0005, ADR 0013).

export type JpegSegment = { marker: number; start: number; end: number };

const startOfScan = 0xda;

// APP1–APP15 hold EXIF, XMP, ICC profiles, Photoshop data and the like, and
// COM holds free text. APP0 (JFIF) only says how the image is encoded.
export const isMetadataMarker = (marker: number) =>
  (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;

// Start-of-frame markers, which hold the image's size. 0xC4 (DHT), 0xC8
// (reserved) and 0xCC (DAC) share the range but aren't frames.
const isFrameMarker = (marker: number) =>
  marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;

// The segments before the image data, or null when the bytes aren't a JPEG
// or end before the image data starts
export const jpegSegments = (bytes: Uint8Array): JpegSegment[] | null => {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const segments: JpegSegment[] = [];
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1]!;
    // Padding: a run of 0xFF before the real marker
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    const length = (bytes[offset + 2]! << 8) | bytes[offset + 3]!;
    if (length < 2) return null;
    const end = offset + 2 + length;
    segments.push({ marker, start: offset, end });
    if (marker === startOfScan) return segments;
    offset = end;
  }
  return null;
};

export type JpegInfo = { width: number; height: number; hasMetadata: boolean };

export const jpegInfo = (bytes: Uint8Array): JpegInfo | null => {
  const segments = jpegSegments(bytes);
  if (!segments) return null;
  const frame = segments.find((segment) => isFrameMarker(segment.marker));
  if (!frame || frame.end > bytes.length || frame.end - frame.start < 9) return null;
  // Frame header: length (2), precision (1), height (2), width (2)
  const height = (bytes[frame.start + 5]! << 8) | bytes[frame.start + 6]!;
  const width = (bytes[frame.start + 7]! << 8) | bytes[frame.start + 8]!;
  if (width === 0 || height === 0) return null;
  return {
    width,
    height,
    hasMetadata: segments.some((segment) => isMetadataMarker(segment.marker)),
  };
};

// The same JPEG without its metadata segments. Browsers' encoders don't add
// any today, but one that did would make every upload fail the server's check.
export const withoutJpegMetadata = (bytes: Uint8Array): Uint8Array | null => {
  const segments = jpegSegments(bytes);
  if (!segments) return null;
  const kept = segments.filter((segment) => !isMetadataMarker(segment.marker));
  const scan = segments.at(-1)!;
  const parts = [
    bytes.subarray(0, 2),
    ...kept
      .filter((segment) => segment !== scan)
      .map((segment) => bytes.subarray(segment.start, segment.end)),
    bytes.subarray(scan.start),
  ];
  const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
};
