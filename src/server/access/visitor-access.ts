import "server-only";
import type { Database } from "@/server/db/client";
import { readAccessTokens } from "./access-cookie";
import { findAccessByTokens } from "./grants";

// What this device has unlocked of the album, if anything
export const findDeviceAccess = async (db: Database, albumId: string) =>
  (await findAccessByTokens(db, albumId, await readAccessTokens(albumId))).access;
