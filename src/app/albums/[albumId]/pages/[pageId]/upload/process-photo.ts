import { withoutJpegMetadata, jpegInfo } from "@/lib/jpeg";
import type { PhotoSize } from "@/lib/photo";
import {
  acceptedPhotoTypes,
  maxOriginalBytes,
  maxOriginalPixels,
  maxStoredBytes,
  scaledSize,
} from "@/lib/photo";
import { readCaptureDate } from "./capture-date";

// Turns a picked photo into the three JPEGs we store (ADR 0005), in a Web
// Worker where the browser can draw there. They're drawn from pixels, so nothing from the original file's
// metadata can survive; only the capture date is read, to fill in the
// photo's editable date (ADR 0017).

export type ProcessedPhoto = {
  width: number;
  height: number;
  takenOn: string | null;
  files: Record<PhotoSize, Blob>;
};

export type ProcessResult =
  | { status: "processed"; photo: ProcessedPhoto }
  | { status: "unsupported" | "too-large" | "unreadable" };

const isAccepted = (type: string) => (acceptedPhotoTypes as readonly string[]).includes(type);

// The pixel size from the file's header, so a huge photo is turned away
// before decoding it could freeze the device
const headerSize = (type: string, start: Uint8Array) => {
  if (type === "image/jpeg") return jpegInfo(start);
  if (type === "image/png" && start.length >= 24) {
    const view = new DataView(start.buffer, start.byteOffset, start.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  return null;
};

const qualities = [0.85, 0.75, 0.6];

// A canvas to draw on and encode from: OffscreenCanvas in the worker, or a
// regular canvas on the page in browsers without it (Safari before 16.4)
type DrawingCanvas = {
  source: CanvasImageSource;
  context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
  toJpeg: (quality: number) => Promise<Blob | null>;
};

const createCanvas = (width: number, height: number): DrawingCanvas => {
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(width, height);
    return {
      source: canvas,
      context: canvas.getContext("2d"),
      toJpeg: (quality) => canvas.convertToBlob({ type: "image/jpeg", quality }),
    };
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return {
    source: canvas,
    context: canvas.getContext("2d"),
    toJpeg: (quality) => new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality)),
  };
};

const encode = async (
  source: CanvasImageSource,
  width: number,
  height: number,
  size: PhotoSize,
) => {
  const canvas = createCanvas(width, height);
  const { context } = canvas;
  if (!context) throw new Error("No canvas");
  // Transparent PNG and WebP areas become white instead of black
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, width, height);

  for (const quality of qualities) {
    const blob = await canvas.toJpeg(quality);
    if (!blob) throw new Error("The encoder didn't make a JPEG");
    const clean = withoutJpegMetadata(new Uint8Array(await blob.arrayBuffer()));
    if (!clean) throw new Error("The encoder didn't make a JPEG");
    if (clean.length <= maxStoredBytes[size]) {
      return {
        canvas: canvas.source,
        blob: new Blob([clean.slice().buffer], { type: "image/jpeg" }),
      };
    }
  }
  throw new Error("Too large after encoding");
};

// Draws the three stored sizes of a photo, or of a frame from a video. The
// width and height are the large size's.
export const drawPhotoSizes = async (
  source: CanvasImageSource,
  size: { width: number; height: number },
): Promise<Record<PhotoSize, Blob>> => {
  const medium = scaledSize(size, "medium");
  const thumb = scaledSize(size, "thumb");
  // Each size is drawn from the one above it, which looks smoother than
  // shrinking the original in one step
  const largeFile = await encode(source, size.width, size.height, "large");
  const mediumFile = await encode(largeFile.canvas, medium.width, medium.height, "medium");
  const thumbFile = await encode(mediumFile.canvas, thumb.width, thumb.height, "thumb");
  return { large: largeFile.blob, medium: mediumFile.blob, thumb: thumbFile.blob };
};

export const processPhoto = async (file: File): Promise<ProcessResult> => {
  if (!isAccepted(file.type)) return { status: "unsupported" };
  if (file.size > maxOriginalBytes) return { status: "too-large" };

  const start = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
  const declared = headerSize(file.type, start);
  if (declared && declared.width * declared.height > maxOriginalPixels) {
    return { status: "too-large" };
  }

  let bitmap: ImageBitmap;
  try {
    // Turns the photo the right way up from its orientation tag
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { status: "unreadable" };
  }
  try {
    if (bitmap.width * bitmap.height > maxOriginalPixels) return { status: "too-large" };
    const large = scaledSize(bitmap, "large");
    return {
      status: "processed",
      photo: {
        width: large.width,
        height: large.height,
        takenOn: file.type === "image/jpeg" ? readCaptureDate(start) : null,
        files: await drawPhotoSizes(bitmap, large),
      },
    };
  } catch {
    return { status: "unreadable" };
  } finally {
    bitmap.close();
  }
};
