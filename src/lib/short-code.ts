import { z } from "zod";

// The random part of a short link: /p/<code> (ADR 0001). Digits and
// consonants only: no vowels, so a printed code can't spell a word, and no
// look-alikes (0/o, 1/l/i), so it can be typed from a sticker by hand.
export const shortCodeAlphabet = "23456789bcdfghjkmnpqrstvwxz";
export const shortCodeLength = 8;

const shortCodePattern = new RegExp(`^[${shortCodeAlphabet}]{${shortCodeLength}}$`);

declare const shortCodeBrand: unique symbol;

export type ShortCode = string & { readonly [shortCodeBrand]: true };

// Typed codes may come back in capitals, so lookups ignore case
export const shortCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(shortCodePattern)
  .transform((code) => code as ShortCode);

// The largest multiple of the alphabet size that fits in a byte. Bytes above
// it are skipped, so every character is equally likely.
const unbiasedByteLimit = 256 - (256 % shortCodeAlphabet.length);

export const generateShortCode = (): ShortCode => {
  let code = "";
  while (code.length < shortCodeLength) {
    for (const byte of crypto.getRandomValues(new Uint8Array(shortCodeLength * 2))) {
      if (byte >= unbiasedByteLimit) continue;
      code += shortCodeAlphabet[byte % shortCodeAlphabet.length];
      if (code.length === shortCodeLength) break;
    }
  }
  return code as ShortCode;
};

export const shortLinkPath = (code: ShortCode) => `/p/${code}`;

// Only a short link may be a return address after signing in, so a crafted
// "next" can't send someone to another site
export const parseShortLinkPath = (value: unknown) => {
  if (typeof value !== "string" || !value.startsWith("/p/")) return null;
  const code = shortCodeSchema.safeParse(value.slice("/p/".length));
  return code.success ? shortLinkPath(code.data) : null;
};
