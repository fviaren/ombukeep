import { readFile } from "node:fs/promises";
import type { MetadataTags } from "mediabunny";
import {
  BlobSource,
  BufferTarget,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  Input,
  MP4,
  MovOutputFormat,
  Output,
} from "mediabunny";
import { beforeAll, describe, expect, it } from "vitest";
import { mp4Info } from "@/lib/mp4";
import { maxOriginalVideoBytes } from "@/lib/video";
import { convertVideo } from "./convert-video";

// Node has no video encoder, so these cover what needs none: small H.264
// videos, which are copied into a new file. e2e/convert-video.spec.ts converts
// for real, in a browser.

const location = "+35.6586+139.7454/";

// Like a phone's file: a QuickTime movie with the date, the place and more
const phoneVideo = async (source: Blob, { repeat = 1 } = {}) => {
  const input = new Input({ source: new BlobSource(source), formats: [MP4] });
  const track = (await input.getPrimaryVideoTrack())!;
  const target = new BufferTarget();
  const output = new Output({ format: new MovOutputFormat({ metadataFormat: "mdta" }), target });
  const pictures = new EncodedVideoPacketSource("avc");
  output.addVideoTrack(pictures, { name: "Fluffy at home" });
  const tags: MetadataTags = {
    title: "Fluffy's secret",
    creationTime: new Date("2026-05-13T14:03:22Z"),
    raw: {
      "com.apple.quicktime.location.ISO6709": location,
      "com.apple.quicktime.creationdate": "2026-05-14T00:03:22+1000",
    },
  };
  output.setMetadataTags(tags);
  await output.start();
  const decoderConfig = (await track.getDecoderConfig())!;
  const length = await track.computeDuration();
  for (let round = 0; round < repeat; round += 1) {
    for await (const packet of new EncodedPacketSink(track).packets()) {
      await pictures.add(packet.clone({ timestamp: packet.timestamp + round * length }), {
        decoderConfig,
      });
    }
  }
  await output.finalize();
  return new Blob([target.buffer!], { type: "video/quicktime" });
};

const textOf = async (file: Blob) => Buffer.from(await file.arrayBuffer()).toString("latin1");

describe("converting a video", () => {
  let drawn: Blob;

  beforeAll(async () => {
    drawn = new Blob([new Uint8Array(await readFile("demo/test-videos/wide.mp4"))]);
  });

  it("writes a new file without the original's place, title, names and date", async () => {
    const original = await phoneVideo(drawn);
    for (const secret of [location, "Fluffy's secret", "Fluffy at home"]) {
      expect(await textOf(original)).toContain(secret);
    }

    const result = await convertVideo(original);
    if (result.status !== "converted") throw new Error(result.status);
    const { video } = result;
    const bytes = new Uint8Array(await video.file.arrayBuffer());
    expect(mp4Info(bytes, bytes.length)).toEqual({
      width: 960,
      height: 540,
      durationMs: video.durationMs,
      hasMetadata: false,
    });
    expect(video.durationMs).toBeCloseTo(6000, -2);
    const text = await textOf(video.file);
    for (const secret of [location, "Fluffy", "com.apple", "2026"]) {
      expect(text).not.toContain(secret);
    }
  });

  it("reads the day it was recorded where it was recorded", async () => {
    const result = await convertVideo(await phoneVideo(drawn));
    expect(result).toMatchObject({ status: "converted", video: { takenOn: "2026-05-14" } });
  });

  it("refuses videos over 10 minutes", async () => {
    const long = await phoneVideo(drawn, { repeat: 101 });
    expect(await convertVideo(long)).toEqual({ status: "video-too-long" });
  });

  it("refuses files over 500 MB without reading them", async () => {
    const huge = Object.defineProperty(new Blob([]), "size", { value: maxOriginalVideoBytes + 1 });
    expect(await convertVideo(huge)).toEqual({ status: "video-too-large" });
  });

  it("says when a file isn't a video it can read", async () => {
    expect(await convertVideo(new Blob(["not a video"]))).toEqual({ status: "video-unreadable" });
    // Cut off halfway
    expect(await convertVideo(drawn.slice(0, 2000))).toEqual({ status: "cannot-convert" });
  });
});
