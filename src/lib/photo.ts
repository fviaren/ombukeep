// Photo limits and field rules (ADR 0005, ADR 0013). Shared by the database
// schema, the server checks and the upload screen, so all three agree.

// A photo is "pending" from the moment its upload is signed until the server
// has checked the stored files; only "ready" photos are ever shown.
export const photoStatuses = ["pending", "ready"] as const;
export type PhotoStatus = (typeof photoStatuses)[number];

export const maxPhotosPerPage = 200;

// Storage counts against the account that uploaded the photo (ADR 0013)
export const storageQuotaBytes = 1024 * 1024 * 1024;

// Checked on the original file, before it's resized in the browser
export const maxOriginalBytes = 25 * 1024 * 1024;
export const maxOriginalPixels = 60_000_000;

export const maxConcurrentUploads = 3;

export const photoAltTextMaxLength = 500;
export const photoCaptionMaxLength = 300;

// Every photo is stored in three sizes, re-encoded in the browser (ADR 0005)
export const photoSizes = ["thumb", "medium", "large"] as const;
export type PhotoSize = (typeof photoSizes)[number];

// The long edge of each stored size, in pixels. Smaller photos are never
// enlarged.
export const photoLongEdge: Record<PhotoSize, number> = { thumb: 480, medium: 1280, large: 2560 };

// Generous for JPEGs of those sizes; anything bigger isn't what the browser
// made, so the server refuses to sign it
export const maxStoredBytes: Record<PhotoSize, number> = {
  thumb: 1024 * 1024,
  medium: 4 * 1024 * 1024,
  large: 12 * 1024 * 1024,
};

export const acceptedPhotoTypes = ["image/jpeg", "image/png", "image/webp"] as const;

// The size of each stored version, from the large one's. The browser draws
// exactly these, and the server checks the stored files against them.
export const scaledSize = (large: { width: number; height: number }, size: PhotoSize) => {
  const scale = Math.min(1, photoLongEdge[size] / Math.max(large.width, large.height));
  return {
    width: Math.max(1, Math.round(large.width * scale)),
    height: Math.max(1, Math.round(large.height * scale)),
  };
};
