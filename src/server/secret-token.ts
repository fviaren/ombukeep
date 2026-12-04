import "server-only";
import { createHash, randomBytes } from "node:crypto";

// A random token for a link or cookie. Only its hash is stored, so a copy of
// the database can't be used to open anything.
export const createSecretToken = () => {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashSecretToken(token) };
};

export const hashSecretToken = (token: string) => createHash("sha256").update(token).digest("hex");
