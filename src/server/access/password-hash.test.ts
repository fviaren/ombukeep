import { describe, expect, it } from "vitest";
import { hashAlbumPassword, verifyAlbumPassword } from "./password-hash";

describe("album password hashing", () => {
  it("stores an argon2id hash that only the right password matches", async () => {
    const hash = await hashAlbumPassword("biscuit loves the beach");
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(hash).not.toContain("biscuit");
    expect(await verifyAlbumPassword("biscuit loves the beach", hash)).toBe(true);
    expect(await verifyAlbumPassword("Biscuit loves the beach", hash)).toBe(false);
  });

  it("salts every hash differently", async () => {
    expect(await hashAlbumPassword("same words")).not.toBe(await hashAlbumPassword("same words"));
  });

  it("accepts the same password typed in another Unicode form", async () => {
    const hash = await hashAlbumPassword("café au lait");
    expect(await verifyAlbumPassword("café au lait", hash)).toBe(true);
  });

  it("ignores spaces a phone keyboard adds around it", async () => {
    const hash = await hashAlbumPassword("biscuit loves the beach");
    expect(await verifyAlbumPassword(" biscuit loves the beach ", hash)).toBe(true);
    expect(await verifyAlbumPassword("biscuit loves  the beach", hash)).toBe(false);
  });

  it("refuses every password when the album has none, or the hash is damaged", async () => {
    expect(await verifyAlbumPassword("anything", null)).toBe(false);
    expect(await verifyAlbumPassword("anything", "not a hash")).toBe(false);
  });
});
