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
