import "server-only";
import { createHmac } from "node:crypto";
import { env } from "@/server/env";
import type { LocalStorage } from "./local-storage";
import { createLocalStorage } from "./local-storage";
import type { PhotoStorage } from "./photo-storage";
import { createR2Storage } from "./r2-storage";

// R2 when its settings are there (always when deployed, see env.ts),
// otherwise the folder on disk
const r2 =
  env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && env.R2_BUCKET
    ? createR2Storage({
        accountId: env.R2_ACCOUNT_ID,
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY,
        bucket: env.R2_BUCKET,
      })
    : null;

// Null whenever R2 is used, so the development-only routes answer nothing
export const localStorage: LocalStorage | null = r2
  ? null
  : createLocalStorage({
      dir: env.PHOTO_STORAGE_DIR,
      // Its own key, derived from the app's secret, so a storage link can
      // never be mistaken for anything else the secret signs
      secret: createHmac("sha256", env.BETTER_AUTH_SECRET)
        .update("local photo storage links")
        .digest("base64url"),
    });

export const photoStorage: PhotoStorage = r2 ?? (localStorage as LocalStorage).storage;
