import { describe, expect, it } from "vitest";
import {
  generateShortCode,
  parseShortLinkPath,
  shortCodeAlphabet,
  shortCodeLength,
  shortCodeSchema,
} from "./short-code";

describe("short codes", () => {
  it("are made only of the safe alphabet", () => {
    const codes = Array.from({ length: 2000 }, generateShortCode);
    for (const code of codes) {
      expect(code).toHaveLength(shortCodeLength);
      expect([...code].every((character) => shortCodeAlphabet.includes(character))).toBe(true);
    }
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("use every character of the alphabet", () => {
    const seen = new Set(Array.from({ length: 2000 }, generateShortCode).join(""));
    expect(seen.size).toBe(shortCodeAlphabet.length);
  });

  it("are read without regard to case or surrounding spaces", () => {
    expect(shortCodeSchema.parse(" BCDF2345 ")).toBe("bcdf2345");
  });

  it.each(["", "bcdf234", "bcdf23456", "bcdf234o", "bcdf2341", "bcdf234a", "../albums"])(
    "rejects %j",
    (value) => {
      expect(shortCodeSchema.safeParse(value).success).toBe(false);
    },
  );

  it("are the only return address accepted after signing in", () => {
    expect(parseShortLinkPath("/p/BCDF2345")).toBe("/p/bcdf2345");
    for (const value of ["https://evil.example/p/bcdf2345", "//evil.example", "/albums", "/p/.."]) {
      expect(parseShortLinkPath(value)).toBeNull();
    }
    expect(parseShortLinkPath(undefined)).toBeNull();
  });
});
