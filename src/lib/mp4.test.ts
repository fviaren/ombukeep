import { describe, expect, it } from "vitest";
import { locationBox, mp4Box, mp4Bytes } from "@/test/mp4-bytes";
import { mp4BytesToCheck, mp4Info } from "./mp4";

const check = (file: Uint8Array) => mp4Info(file, file.length);

describe("mp4Info", () => {
  it("reads the size and duration of a plain video", () => {
    expect(check(mp4Bytes({ width: 1280, height: 720, durationMs: 83_400 }))).toEqual({
      width: 1280,
      height: 720,
      durationMs: 83_400,
      hasMetadata: false,
    });
    expect(check(mp4Bytes({ withSound: false }))).toMatchObject({ hasMetadata: false });
  });

  it("gives the size as shown when the video is turned on its side", () => {
    expect(check(mp4Bytes({ width: 1280, height: 720, isTurned: true }))).toMatchObject({
      width: 720,
      height: 1280,
    });
  });

  it("only needs the part of the file before the pictures", () => {
    const file = mp4Bytes({ pictureBytes: 50_000 });
    const needed = mp4BytesToCheck(file.subarray(0, 200));
    expect(needed).toBeLessThan(file.length);
    expect(mp4Info(file.subarray(0, needed!), file.length)).not.toBeNull();
    expect(mp4Info(file.subarray(0, needed! - 16), file.length)).toBeNull();
  });

  it.each([
    ["a location in the movie", { inMovie: [locationBox()] }],
    ["a location in a track", { inTrack: [locationBox()] }],
    ["other descriptions", { inMovie: [mp4Box("meta", new Uint8Array(20))] }],
    ["a box it doesn't know", { inMovie: [mp4Box("uuid", new Uint8Array(40))] }],
    ["something hidden in padding", { beforePictures: [mp4Box("free", new Uint8Array([1]))] }],
    [
      "a track with a phone's own data",
      { extraTracks: [{ kind: "meta", codec: "mebx", durationMs: 15_000 }] },
    ],
  ])("finds %s", (_, options) => {
    expect(check(mp4Bytes(options))).toMatchObject({ hasMetadata: true });
  });

  it("accepts empty padding", () => {
    const file = mp4Bytes({ beforePictures: [mp4Box("free", new Uint8Array(8))] });
    expect(check(file)).toMatchObject({ hasMetadata: false });
  });

  it("uses the longest duration when the file's parts disagree", () => {
    const extraTracks = [{ kind: "soun", codec: "mp4a", durationMs: 900_000 }];
    expect(check(mp4Bytes({ withSound: false, extraTracks }))).toMatchObject({
      durationMs: 900_000,
    });
  });

  it.each([
    ["another video format", mp4Bytes({ codec: "hvc1" })],
    ["a file with the pictures first", mp4Bytes({ picturesFirst: true })],
    ["anything after the pictures", mp4Bytes({ afterPictures: [locationBox()] })],
    ["a file cut short", mp4Bytes().subarray(0, -10)],
    ["a video with no duration", mp4Bytes({ durationMs: 0 })],
    ["two videos", mp4Bytes({ extraTracks: [{ kind: "vide", codec: "avc1", durationMs: 1 }] })],
    ["a file that isn't an MP4", new TextEncoder().encode("<html>not a video</html>")],
    ["an empty file", new Uint8Array()],
  ])("refuses %s", (_, file) => {
    expect(check(file)).toBeNull();
  });

  it("never fails on damaged files", () => {
    const file = mp4Bytes({ inMovie: [locationBox()] });
    for (let offset = 0; offset < file.length - 1000; offset++) {
      const damaged = file.slice();
      damaged[offset] = 0xff;
      expect(() => check(damaged)).not.toThrow();
      expect(() => check(file.subarray(0, offset))).not.toThrow();
    }
  });
});
