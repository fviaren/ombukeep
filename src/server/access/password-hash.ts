import "server-only";
import { argon2, randomBytes, timingSafeEqual } from "node:crypto";

// Album passwords are hashed with argon2id (ADR 0001), using Node's built-in
// implementation, with the parameters OWASP recommends for it: 19 MiB of
// memory, 2 passes, 1 lane. Hashes are stored in the usual PHC string form,
// so the parameters can change later without breaking old hashes.
const parameters = { memory: 19_456, passes: 2, parallelism: 1 } as const;
const saltLength = 16;
const tagLength = 32;
const version = 19;

// The same password can arrive in different Unicode forms from different
// keyboards, and phone keyboards often add a space after a word
const normalize = (password: string) => password.normalize("NFC").trim();

type HashParameters = { memory: number; passes: number; parallelism: number };

const derive = (password: string, salt: Buffer, options: HashParameters, length: number) =>
  new Promise<Buffer>((resolve, reject) => {
    argon2(
      "argon2id",
      { message: normalize(password), nonce: salt, tagLength: length, ...options },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });

const toBase64 = (buffer: Buffer) => buffer.toString("base64").replace(/=+$/, "");

export const hashAlbumPassword = async (password: string) => {
  const salt = randomBytes(saltLength);
  const key = await derive(password, salt, parameters, tagLength);
  const { memory, passes, parallelism } = parameters;
  return `$argon2id$v=${version}$m=${memory},t=${passes},p=${parallelism}$${toBase64(salt)}$${toBase64(key)}`;
};

const phcPattern =
  /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

const checkHash = async (password: string, hash: string) => {
  const match = phcPattern.exec(hash);
  if (!match) return false;
  const [, memory, passes, parallelism, salt, key] = match;
  const expected = Buffer.from(key ?? "", "base64");
  const actual = await derive(
    password,
    Buffer.from(salt ?? "", "base64"),
    { memory: Number(memory), passes: Number(passes), parallelism: Number(parallelism) },
    expected.length,
  );
  return timingSafeEqual(actual, expected);
};

// Albums without a password are checked against this instead, so the answer
// takes as long as for a real one and doesn't reveal which albums have one
let placeholderHash: Promise<string> | undefined;

export const verifyAlbumPassword = async (password: string, hash: string | null) => {
  if (hash) return checkHash(password, hash);
  placeholderHash ??= hashAlbumPassword(randomBytes(16).toString("hex"));
  await checkHash(password, await placeholderHash);
  return false;
};
