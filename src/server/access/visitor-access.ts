import "server-only";
import type { Database } from "@/server/db/client";
import { readAccessToken } from "./access-cookie";
import { findAccessByToken } from "./grants";

// Whether this device has unlocked the album
export const findDeviceAccess = async (db: Database, albumId: string) => {
  const token = await readAccessToken(albumId);
  return token ? findAccessByToken(db, albumId, token) : null;
};
