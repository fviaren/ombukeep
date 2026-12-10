// Hand-built JPEG headers for tests: just the segments, with an empty scan
const segment = (marker: number, body: number[]) => [
  0xff,
  marker,
  (body.length + 2) >> 8,
  (body.length + 2) & 0xff,
  ...body,
];

const app0 = segment(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);

const frame = (width: number, height: number) =>
  segment(0xc0, [8, height >> 8, height & 0xff, width >> 8, width & 0xff, 1, 1, 0x11, 0]);

const scan = [...segment(0xda, [1, 1, 0, 0, 0x3f, 0]), 0x12, 0x34, 0xff, 0xd9];

export const jpegBytes = ({
  width = 800,
  height = 600,
  extra = [],
}: { width?: number; height?: number; extra?: number[][] } = {}) =>
  new Uint8Array([0xff, 0xd8, ...app0, ...extra.flat(), ...frame(width, height), ...scan]);

export const commentSegment = (text: string) =>
  segment(
    0xfe,
    [...text].map((character) => character.charCodeAt(0)),
  );

type ExifOptions = { original?: string; modified?: string; littleEndian?: boolean };

// An APP1 EXIF segment with DateTime in the first directory and
// DateTimeOriginal in the EXIF directory, as cameras and phones write them
export const exifSegment = ({ original, modified, littleEndian = true }: ExifOptions) => {
  const bytes: number[] = [];
  const u16 = (value: number) =>
    littleEndian ? [value & 0xff, value >> 8] : [value >> 8, value & 0xff];
  const u32 = (value: number) => {
    const big = [(value >>> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
    return littleEndian ? big.reverse() : big;
  };
  const ascii = (text: string) => [...text, "\0"].map((character) => character.charCodeAt(0));

  // Layout: header (8), IFD0 at 8 with two entries (2 + 24 + 4 = 30), EXIF
  // IFD at 38 with one entry (2 + 12 + 4 = 18), then the strings at 56 and 76
  const modifiedAt = 56;
  const originalAt = 76;
  bytes.push(...(littleEndian ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8));
  bytes.push(...u16(2));
  bytes.push(
    ...u16(0x0132),
    ...u16(2),
    ...u32(modified ? modified.length + 1 : 0),
    ...u32(modifiedAt),
  );
  bytes.push(...u16(0x8769), ...u16(4), ...u32(1), ...u32(38));
  bytes.push(...u32(0));
  bytes.push(...u16(1));
  bytes.push(
    ...u16(0x9003),
    ...u16(2),
    ...u32(original ? original.length + 1 : 0),
    ...u32(originalAt),
  );
  bytes.push(...u32(0));
  const pad = (to: number) => {
    while (bytes.length < to) bytes.push(0);
  };
  pad(modifiedAt);
  if (modified) bytes.push(...ascii(modified));
  pad(originalAt);
  if (original) bytes.push(...ascii(original));
  pad(originalAt + 20);
  return segment(0xe1, [0x45, 0x78, 0x69, 0x66, 0, 0, ...bytes]);
};
