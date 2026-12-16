// Builds small MP4 files box by box, for tests. The boxes are real; the
// pictures in them are not.

type Content = Uint8Array | readonly Uint8Array[];

const join = (parts: readonly Uint8Array[]) => {
  const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
};

const text = (value: string) => Uint8Array.from(value, (letter) => letter.charCodeAt(0));

const numbers = (...values: number[]) => {
  const view = new DataView(new ArrayBuffer(values.length * 4));
  values.forEach((value, index) => view.setUint32(index * 4, value));
  return new Uint8Array(view.buffer);
};

export const mp4Box = (type: string, content: Content = new Uint8Array()) => {
  const inside = content instanceof Uint8Array ? content : join(content);
  return join([numbers(inside.length + 8), text(type), inside]);
};

// Where phones write the location: "+35.6586+139.7454/" in movie user data
export const locationBox = () => mp4Box("udta", mp4Box("©xyz", text("+35.6586+139.7454/")));

type Track = { kind: string; codec: string; durationMs: number; extra?: Uint8Array };

type Mp4Options = {
  width?: number;
  height?: number;
  durationMs?: number;
  // Turned a quarter, the way phones store upright videos
  isTurned?: boolean;
  codec?: string;
  withSound?: boolean;
  extraTracks?: readonly Track[];
  // Boxes added to the movie, to the video's track, between the movie and
  // the pictures, and after the pictures
  inMovie?: readonly Uint8Array[];
  inTrack?: readonly Uint8Array[];
  beforePictures?: readonly Uint8Array[];
  afterPictures?: readonly Uint8Array[];
  picturesFirst?: boolean;
  pictureBytes?: number;
};

const one = 0x10000;

const trackBox = (
  { kind, codec, durationMs }: Track,
  { width, height, isTurned }: { width: number; height: number; isTurned: boolean },
  extra: readonly Uint8Array[] = [],
) =>
  mp4Box("trak", [
    mp4Box("tkhd", [
      // Version and flags, times, id, reserved, duration, reserved, layer
      // and volume
      numbers(3, 0, 0, 1, 0, durationMs, 0, 0, 0, 0),
      isTurned
        ? numbers(0, one, 0, -one >>> 0, 0, 0, 0, 0, 0x40000000)
        : numbers(one, 0, 0, 0, one, 0, 0, 0, 0x40000000),
      numbers(width * one, height * one),
    ]),
    mp4Box("mdia", [
      mp4Box("mdhd", numbers(0, 0, 0, 1000, durationMs, 0)),
      mp4Box("hdlr", [numbers(0, 0), text(kind), numbers(0, 0, 0), text("\0")]),
      mp4Box(
        "minf",
        mp4Box("stbl", [
          mp4Box("stsd", [numbers(0, 1), mp4Box(codec, new Uint8Array(78))]),
          mp4Box("stts", numbers(0, 0)),
        ]),
      ),
    ]),
    ...extra,
  ]);

export const mp4Bytes = ({
  width = 1280,
  height = 720,
  durationMs = 15_000,
  isTurned = false,
  codec = "avc1",
  withSound = true,
  extraTracks = [],
  inMovie = [],
  inTrack = [],
  beforePictures = [],
  afterPictures = [],
  picturesFirst = false,
  pictureBytes = 1000,
}: Mp4Options = {}) => {
  const shape = { width, height, isTurned };
  const none = { width: 0, height: 0, isTurned: false };
  const movie = mp4Box("moov", [
    mp4Box("mvhd", [numbers(0, 0, 0, 1000, durationMs), new Uint8Array(80)]),
    trackBox({ kind: "vide", codec, durationMs }, shape, inTrack),
    ...(withSound ? [trackBox({ kind: "soun", codec: "mp4a", durationMs }, none)] : []),
    ...extraTracks.map((track) => trackBox(track, none)),
    ...inMovie,
  ]);
  const pictures = mp4Box("mdat", new Uint8Array(pictureBytes));
  return join([
    mp4Box("ftyp", text("isom\0\0\0\0isomavc1")),
    ...(picturesFirst ? [pictures, movie] : [movie, ...beforePictures, pictures]),
    ...afterPictures,
  ]);
};
