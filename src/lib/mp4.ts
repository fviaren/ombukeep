// Reads the boxes at the start of an MP4 file, without decoding the video.
// The server uses it to check stored files (ADR 0006, ADR 0021).
//
// An MP4 is a list of boxes, each with a size, a four-letter type and its
// contents, which can be more boxes. The "moov" box describes the video, and
// "mdat" holds the pictures and sound. Metadata such as a phone's location
// can sit in several places, so instead of looking for each one, only the
// boxes a plain video needs are allowed and anything else counts as metadata.

export type Mp4Info = {
  // As shown, after any rotation the file asks for
  width: number;
  height: number;
  durationMs: number;
  hasMetadata: boolean;
};

type Box = { type: string; start: number; contentStart: number; end: number };

// Children each container may have in a file with nothing extra
const allowedChildren: Record<string, readonly string[]> = {
  moov: ["mvhd", "trak"],
  trak: ["tkhd", "edts", "mdia"],
  edts: ["elst"],
  mdia: ["mdhd", "hdlr", "minf"],
  minf: ["vmhd", "smhd", "dinf", "stbl"],
  dinf: ["dref"],
  stbl: [
    "stsd",
    "stts",
    "ctts",
    "cslg",
    "stss",
    "stsc",
    "stsz",
    "stz2",
    "stco",
    "co64",
    "sdtp",
    "sgpd",
    "sbgp",
  ],
};

const viewOf = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

const typeAt = (bytes: Uint8Array, offset: number) =>
  String.fromCharCode(...bytes.subarray(offset, offset + 4));

// The box starting at an offset. Its end can lie past the bytes given. Null
// when its header isn't all there or makes no sense.
const boxAt = (bytes: Uint8Array, start: number): Box | null => {
  if (start + 8 > bytes.length) return null;
  const view = viewOf(bytes);
  const size = view.getUint32(start);
  const type = typeAt(bytes, start + 4);
  // 1 means the real size follows, for boxes that can pass 4 GB
  if (size === 1) {
    if (start + 16 > bytes.length) return null;
    const large = Number(view.getBigUint64(start + 8));
    return large < 16 ? null : { type, start, contentStart: start + 16, end: start + large };
  }
  // 0 would mean "until the end of the file", which no file we make uses
  return size < 8 ? null : { type, start, contentStart: start + 8, end: start + size };
};

// Every box between two offsets, or null when they don't fill it exactly
const boxesIn = (bytes: Uint8Array, start: number, end: number): Box[] | null => {
  const boxes: Box[] = [];
  let offset = start;
  while (offset < end) {
    const box = boxAt(bytes, offset);
    if (!box || box.end > end) return null;
    boxes.push(box);
    offset = box.end;
  }
  return boxes;
};

const isPadding = (box: Box) => box.type === "free" || box.type === "skip";

// How much of the file has to be read before mp4Info can check it: up to the
// header of the box with the pictures, which comes after the description.
// Null when the file doesn't start like one of ours.
export const mp4BytesToCheck = (start: Uint8Array): number | null => {
  const fileType = boxAt(start, 0);
  if (fileType?.type !== "ftyp") return null;
  let offset = fileType.end;
  for (;;) {
    const box = boxAt(start, offset);
    if (!box) return null;
    if (box.type === "moov") return box.end + 16;
    if (!isPadding(box)) return null;
    offset = box.end;
  }
};

// What the start of the file says about the video, or null when it isn't a
// plain MP4 with one H.264 video, at most one sound track, and nothing after
// the pictures. `fileBytes` is the size of the whole file.
export const mp4Info = (bytes: Uint8Array, fileBytes: number): Mp4Info | null => {
  const topLevel: Box[] = [];
  let offset = 0;
  while (topLevel.at(-1)?.type !== "mdat") {
    const box = boxAt(bytes, offset);
    if (!box) return null;
    topLevel.push(box);
    offset = box.end;
  }
  const types = topLevel.filter((box) => !isPadding(box)).map((box) => box.type);
  if (types.join() !== "ftyp,moov,mdat" || topLevel[0]?.type !== "ftyp") return null;
  if (topLevel.at(-1)!.end !== fileBytes) return null;

  const movie = topLevel.find((box) => box.type === "moov")!;
  const children = boxesIn(bytes, movie.contentStart, movie.end);
  if (!children) return null;
  const header = children.find((box) => box.type === "mvhd");
  const tracks = children.filter((box) => box.type === "trak").map((box) => readTrack(bytes, box));
  if (!header || tracks.some((track) => track === null)) return null;

  const videos = tracks.filter((track) => track?.handler === "vide");
  const sounds = tracks.filter((track) => track?.handler === "soun");
  const [video] = videos;
  if (videos.length !== 1 || sounds.length > 1) return null;
  if (!video?.size || (video.codec !== "avc1" && video.codec !== "avc3")) return null;

  // The longest of what the file and its tracks say, so none can hide a
  // longer video
  const durations = [
    readDuration(bytes, header),
    ...tracks.map((track) => track?.durationMs ?? null),
  ];
  if (durations.some((duration) => duration === null)) return null;
  const durationMs = Math.max(...durations.map(Number));
  if (durationMs <= 0) return null;

  return {
    ...video.size,
    durationMs,
    hasMetadata:
      // Phones keep the location in a track of its own too
      videos.length + sounds.length !== tracks.length ||
      topLevel.some((box) => isPadding(box) && !isEmpty(bytes, box)) ||
      !hasOnlyAllowedBoxes(bytes, movie),
  };
};

const isEmpty = (bytes: Uint8Array, box: Box) =>
  bytes.subarray(box.contentStart, box.end).every((byte) => byte === 0);

const hasOnlyAllowedBoxes = (bytes: Uint8Array, parent: Box): boolean => {
  const allowed = allowedChildren[parent.type];
  // No list: a box with plain values inside, not more boxes
  if (!allowed) return true;
  const children = boxesIn(bytes, parent.contentStart, parent.end);
  return (
    children !== null &&
    children.every((child) => allowed.includes(child.type) && hasOnlyAllowedBoxes(bytes, child))
  );
};

const findChild = (bytes: Uint8Array, parent: Box | undefined, type: string) =>
  parent && boxesIn(bytes, parent.contentStart, parent.end)?.find((box) => box.type === type);

const readTrack = (bytes: Uint8Array, track: Box) => {
  const header = findChild(bytes, track, "tkhd");
  const media = findChild(bytes, track, "mdia");
  const mediaHeader = findChild(bytes, media, "mdhd");
  const handler = findChild(bytes, media, "hdlr");
  const table = findChild(bytes, findChild(bytes, media, "minf"), "stbl");
  const formats = findChild(bytes, table, "stsd");
  if (!header || !mediaHeader || !handler || !formats) return null;
  // Version and flags (4), a reserved field (4), then the track's kind
  if (handler.contentStart + 12 > handler.end) return null;
  return {
    handler: typeAt(bytes, handler.contentStart + 8),
    // Version and flags (4), the number of formats (4), then the first one
    codec: boxAt(bytes.subarray(0, formats.end), formats.contentStart + 8)?.type ?? null,
    durationMs: readDuration(bytes, mediaHeader),
    size: readShownSize(bytes, header),
  };
};

// mvhd and mdhd start the same way: version (1), flags (3), created and
// modified, the units per second (4) and the duration. Version 1 uses 8 bytes
// instead of 4 for the times and the duration.
const readDuration = (bytes: Uint8Array, box: Box): number | null => {
  const isLong = bytes[box.contentStart] === 1;
  const unitsAt = box.contentStart + (isLong ? 20 : 12);
  if (unitsAt + (isLong ? 12 : 8) > box.end) return null;
  const view = viewOf(bytes);
  const unitsPerSecond = view.getUint32(unitsAt);
  const duration = isLong ? Number(view.getBigUint64(unitsAt + 4)) : view.getUint32(unitsAt + 4);
  return unitsPerSecond === 0 ? null : Math.round((duration / unitsPerSecond) * 1000);
};

// The end of tkhd: a 3 × 3 matrix (36), then the width and height (4 each),
// as whole numbers with 16 bits after the point. A matrix that swaps the axes
// is a video turned on its side.
const readShownSize = (bytes: Uint8Array, box: Box) => {
  const matrixAt = box.end - 44;
  if (matrixAt < box.contentStart) return null;
  const view = viewOf(bytes);
  const width = Math.round(view.getUint32(matrixAt + 36) / 65536);
  const height = Math.round(view.getUint32(matrixAt + 40) / 65536);
  if (width === 0 || height === 0) return null;
  const isTurned = view.getInt32(matrixAt) === 0 && view.getInt32(matrixAt + 4) !== 0;
  return isTurned ? { width: height, height: width } : { width, height };
};
