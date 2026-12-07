import { jpegSegments } from "@/lib/jpeg";

// Reads the date a JPEG photo was taken from its EXIF block, in the browser
// (ADR 0017). Only the date: nothing else in the block is read. Anything it
// can't read gives null, never an error.

const exifApp1 = 0xe1;
const tagDateTime = 0x0132;
const tagExifPointer = 0x8769;
const tagDateTimeOriginal = 0x9003;
const typeAscii = 2;
const typeLong = 4;

export const readCaptureDate = (bytes: Uint8Array): string | null => {
  try {
    const segment = jpegSegments(bytes)?.find(
      (candidate) => candidate.marker === exifApp1 && isExifHeader(bytes, candidate.start + 4),
    );
    if (!segment || segment.end > bytes.length) return null;
    // The TIFF structure after "Exif\0\0"; its offsets count from here
    const tiff = new DataView(
      bytes.buffer,
      bytes.byteOffset + segment.start + 10,
      segment.end - segment.start - 10,
    );
    return readTiffDate(tiff);
  } catch {
    return null;
  }
};

const isExifHeader = (bytes: Uint8Array, at: number) =>
  [0x45, 0x78, 0x69, 0x66, 0, 0].every((byte, index) => bytes[at + index] === byte);

const readTiffDate = (tiff: DataView) => {
  const order = tiff.getUint16(0);
  if (order !== 0x4949 && order !== 0x4d4d) return null;
  const little = order === 0x4949;
  if (tiff.getUint16(2, little) !== 42) return null;

  const firstIfd = readIfd(tiff, tiff.getUint32(4, little), little);
  const exifIfdOffset = firstIfd.get(tagExifPointer);
  const exifIfd =
    exifIfdOffset?.type === typeLong
      ? readIfd(tiff, tiff.getUint32(exifIfdOffset.valueAt, little), little)
      : new Map<number, IfdEntry>();

  for (const entry of [exifIfd.get(tagDateTimeOriginal), firstIfd.get(tagDateTime)]) {
    const date = entry && toIsoDate(readAscii(tiff, entry, little));
    if (date) return date;
  }
  return null;
};

type IfdEntry = { type: number; count: number; valueAt: number };

// The entries of one directory: 12 bytes each, after a 2-byte count
const readIfd = (tiff: DataView, offset: number, little: boolean) => {
  const entries = new Map<number, IfdEntry>();
  const count = tiff.getUint16(offset, little);
  for (let index = 0; index < count; index += 1) {
    const at = offset + 2 + index * 12;
    entries.set(tiff.getUint16(at, little), {
      type: tiff.getUint16(at + 2, little),
      count: tiff.getUint32(at + 4, little),
      valueAt: at + 8,
    });
  }
  return entries;
};

const readAscii = (tiff: DataView, entry: IfdEntry, little: boolean) => {
  if (entry.type !== typeAscii || entry.count > 64) return "";
  // Values longer than 4 bytes are stored elsewhere, at the offset given
  const start = entry.count > 4 ? tiff.getUint32(entry.valueAt, little) : entry.valueAt;
  let text = "";
  for (let index = 0; index < entry.count; index += 1) {
    const code = tiff.getUint8(start + index);
    if (code === 0) break;
    text += String.fromCharCode(code);
  }
  return text;
};

// "2022:05:13 14:03:22" → "2022-05-13", if it's a real calendar date
const toIsoDate = (text: string) => {
  const match = /^(\d{4}):(\d{2}):(\d{2})/.exec(text);
  if (!match) return null;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const iso = `${year}-${month}-${day}`;
  if (Number(year) < 1900 || date.toISOString().slice(0, 10) !== iso) return null;
  return iso;
};
