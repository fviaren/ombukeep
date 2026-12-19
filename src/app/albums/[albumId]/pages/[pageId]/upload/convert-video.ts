import type { ConversionVideoOptions, InputAudioTrack, InputVideoTrack } from "mediabunny";
import {
  AppendOnlyStreamTarget,
  BlobSource,
  CanvasSink,
  Conversion,
  Input,
  MATROSKA,
  MP4,
  Mp4OutputFormat,
  Output,
  QTFF,
  Quality,
  WEBM,
} from "mediabunny";
import type { Mp4Info } from "@/lib/mp4";
import { mp4BytesToCheck, mp4Info } from "@/lib/mp4";
import type { PhotoSize } from "@/lib/photo";
import { photoLongEdge } from "@/lib/photo";
import {
  maxOriginalVideoBytes,
  maxVideoBytes,
  maxVideoDurationMs,
  posterSecond,
} from "@/lib/video";
import { drawPhotoSizes } from "./process-photo";
import { recordedOn } from "./recorded-date";

// Turns a picked video into the MP4 we store (ADR 0006): H.264 at up to 720p,
// written as a new file, so nothing from the original's metadata survives.
// Only the recorded date is read, to fill in the video's editable date.

export type ConvertedVideo = {
  width: number;
  height: number;
  durationMs: number;
  takenOn: string | null;
  file: Blob;
  // Null where the browser can't decode a frame here; the page then takes it
  // from its own player
  poster: Record<PhotoSize, Blob> | null;
};

export type ConvertResult =
  | { status: "converted"; video: ConvertedVideo }
  | {
      status:
        | "video-unreadable"
        | "video-too-large"
        | "video-too-long"
        | "cannot-convert"
        | "cannot-convert-sound";
    };

const formats = [MP4, QTFF, WEBM, MATROSKA];

const maxFramesPerSecond = 30;
const bitsPerSecond = 2_500_000;
const fullSizePixels = 1280 * 720;

const readBytes = async (file: Blob, length: number) =>
  new Uint8Array(await file.slice(0, length).arrayBuffer());

// What the server will see when it checks the file
const readInfo = async (file: Blob) => {
  const needed = mp4BytesToCheck(await readBytes(file, 64 * 1024));
  return needed === null ? null : mp4Info(await readBytes(file, needed), file.size);
};

// Encoders want even sizes
const toEven = (length: number) => Math.max(2, Math.round(length / 2) * 2);

const outputSize = (width: number, height: number) => {
  const scale = Math.min(1, photoLongEdge.medium / Math.max(width, height));
  return { width: toEven(width * scale), height: toEven(height * scale) };
};

// One way to make the file. "copy" moves the pictures over as they are.
type Attempt = "copy" | { bitrate: number };

type Size = { width: number; height: number };

const pictureOptions = async (
  track: InputVideoTrack,
  { shown, size }: { shown: Size; size: Size },
  attempt: Attempt,
): Promise<ConversionVideoOptions> => {
  if (attempt === "copy") return { codec: "avc" };
  const { averagePacketRate } = await track.computePacketStats(100);
  return {
    ...size,
    fit: "fill",
    codec: "avc",
    quality: new Quality({ bitrate: attempt.bitrate, bitrateMode: "variable" }),
    // Turned upright in the pictures themselves, so every player agrees
    allowTransformationMetadata: false,
    // Phones don't hit 30 exactly, and dropping a frame now and then shows
    ...(averagePacketRate > maxFramesPerSecond + 1 && { frameRate: maxFramesPerSecond }),
    // Redrawing turns HDR into ordinary colours. Resizing redraws anyway; asking
    // for the whole picture does it at the same size too.
    ...((await track.hasHighDynamicRange()) && { crop: { left: 0, top: 0, ...shown } }),
  };
};

// Recent iPhones add a second, spatial sound track that browsers can't read,
// next to an ordinary AAC one
const chooseSound = async (input: Input) => {
  const tracks = await input.getAudioTracks();
  const codecs = await Promise.all(tracks.map((track) => track.getCodec()));
  return tracks[codecs.indexOf("aac")] ?? (await input.getPrimaryAudioTrack());
};

const write = async (
  input: Input,
  tracks: { video: InputVideoTrack; sound: InputAudioTrack | null },
  options: ConversionVideoOptions,
  attempt: Attempt,
  onProgress: (percent: number) => void,
) => {
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const output = new Output({
    // The index goes first, so playing can start before everything has loaded
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target: new AppendOnlyStreamTarget(
      new WritableStream({ write: (chunk) => void chunks.push(new Uint8Array(chunk)) }),
    ),
  });
  const conversion = await Conversion.init({
    input,
    output,
    video: (track) => (track === tracks.video ? options : { discard: true }),
    audio: (track) => (track === tracks.sound ? { codec: "aac" } : { discard: true }),
    // Without this, the original's title, location and so on are copied
    tags: { creationTime: null },
    // Pictures and sound may move together, never apart
    copy: { mode: attempt === "copy" ? "forced" : "preferred", shiftTolerance: Infinity },
    showWarnings: false,
  });
  const isLeftOut = (track: InputVideoTrack | InputAudioTrack | null) =>
    conversion.discardedTracks.some((discarded) => discarded.track === track);
  if (isLeftOut(tracks.video) || !conversion.isValid) return "cannot-convert";
  if (isLeftOut(tracks.sound)) return "cannot-convert-sound";

  conversion.onProgress = (share) => onProgress(Math.min(99, Math.floor(share * 100)));
  await conversion.execute();
  return new Blob(chunks, { type: "video/mp4" });
};

const makePoster = async (file: Blob, { width, height, durationMs }: Mp4Info) => {
  const input = new Input({ source: new BlobSource(file), formats: [MP4] });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) return null;
    const sink = new CanvasSink(track, { width, height, fit: "fill" });
    const start = await track.getFirstTimestamp();
    const frame =
      (await sink.getCanvas(start + posterSecond(durationMs))) ?? (await sink.getCanvas(start));
    return frame && (await drawPhotoSizes(frame.canvas, { width, height }));
  } catch {
    return null;
  } finally {
    input.dispose();
  }
};

export const convertVideo = async (
  file: Blob,
  onProgress: (percent: number) => void = () => undefined,
): Promise<ConvertResult> => {
  if (file.size > maxOriginalVideoBytes) return { status: "video-too-large" };
  const input = new Input({ source: new BlobSource(file), formats });
  try {
    const video = (await input.canRead()) ? await input.getPrimaryVideoTrack() : null;
    if (!video) return { status: "video-unreadable" };
    const sound = await chooseSound(input);
    const durationMs = (await input.computeDuration(sound ? [video, sound] : [video])) * 1000;
    if (durationMs > maxVideoDurationMs) return { status: "video-too-long" };
    const takenOn = recordedOn(await input.getMetadataTags());

    // A track's name would be copied even without any tags
    for (const track of [video, sound]) {
      if (track) track.getName = async () => null;
    }

    const shown = {
      width: await video.getDisplayWidth(),
      height: await video.getDisplayHeight(),
    };
    const size = outputSize(shown.width, shown.height);
    const isSmallEnough =
      Math.max(shown.width, shown.height) <= photoLongEdge.medium &&
      file.size <= maxVideoBytes(durationMs);
    const bitrate = Math.max(
      500_000,
      Math.round(bitsPerSecond * Math.min(1, (size.width * size.height) / fullSizePixels)),
    );
    const attempts: Attempt[] = [
      // Faster, without losing quality, and it needs no video encoder
      ...((await video.getCodec()) === "avc" && isSmallEnough ? (["copy"] as const) : []),
      { bitrate },
      // Encoders can miss their target by a lot in very busy scenes
      { bitrate: bitrate / 2 },
    ];

    let problem: "cannot-convert" | "cannot-convert-sound" = "cannot-convert";
    for (const attempt of attempts) {
      const options = await pictureOptions(video, { shown, size }, attempt);
      const result = await write(input, { video, sound }, options, attempt, onProgress).catch(
        () => "cannot-convert" as const,
      );
      if (typeof result === "string") {
        problem = result;
        continue;
      }
      const info = await readInfo(result);
      if (!info || info.hasMetadata || result.size > maxVideoBytes(info.durationMs)) continue;
      if (info.durationMs > maxVideoDurationMs) return { status: "video-too-long" };
      return {
        status: "converted",
        video: {
          width: info.width,
          height: info.height,
          durationMs: info.durationMs,
          takenOn,
          file: result,
          poster: await makePoster(result, info),
        },
      };
    }
    return { status: problem };
  } catch {
    return { status: "video-unreadable" };
  } finally {
    input.dispose();
  }
};
