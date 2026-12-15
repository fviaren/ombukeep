import type { PhotoStorage } from "@/server/storage/photo-storage";

const notUsed = () => Promise.reject(new Error("Not used"));

// Storage whose every call fails, for tests to override the few they expect
export const unusedStorage: PhotoStorage = {
  signUpload: notUsed,
  signDownload: notUsed,
  putFile: notUsed,
  readStart: notUsed,
  fileSize: notUsed,
  startParts: notUsed,
  findParts: notUsed,
  signPart: notUsed,
  completeParts: notUsed,
  cancelUnfinishedParts: notUsed,
  deleteFiles: notUsed,
};
