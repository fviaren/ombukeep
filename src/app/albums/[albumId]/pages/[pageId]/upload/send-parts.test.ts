import { describe, expect, it, vi } from "vitest";
import type { PartUpload } from "@/server/media/video-uploads";
import { sendParts } from "./send-parts";

const part = (number: number): PartUpload => ({
  number,
  start: (number - 1) * 10,
  bytes: 10,
  url: `/part/${number}`,
  headers: {},
});

// Storage that keeps what arrives and knows what's missing, like the server
const setUp = (count: number) => {
  const all = Array.from({ length: count }, (_, index) => part(index + 1));
  const stored = new Set<number>();
  const sends: number[] = [];
  let clock = 0;
  const options = {
    parts: all,
    send: vi.fn(async ({ number, bytes }: PartUpload, onProgress: (sent: number) => void) => {
      sends.push(number);
      onProgress(bytes);
      stored.add(number);
      return true;
    }),
    renew: vi.fn(async (): Promise<PartUpload[] | null> =>
      all.filter(({ number }) => !stored.has(number)),
    ),
    onProgress: vi.fn(),
    wait: vi.fn(async () => undefined),
    isCancelled: vi.fn(() => false),
    now: () => clock,
  };
  return { options, stored, sends, pass: (ms: number) => (clock += ms) };
};

describe("sending a video in parts", () => {
  it("sends every part once", async () => {
    const { options, sends } = setUp(5);
    expect(await sendParts(options)).toBe(true);
    expect(sends.toSorted()).toEqual([1, 2, 3, 4, 5]);
    expect(options.renew).not.toHaveBeenCalled();
    expect(options.onProgress).toHaveBeenLastCalledWith(50);
  });

  it("only repeats the part that failed, with a new link", async () => {
    const { options, sends } = setUp(5);
    options.send.mockImplementationOnce(async () => false);
    expect(await sendParts(options)).toBe(true);
    expect(options.renew).toHaveBeenCalledTimes(1);
    expect(sends.toSorted()).toEqual([1, 2, 3, 4, 5]);
  });

  it("asks for new links before the old ones expire, without waiting", async () => {
    const { options, sends, pass } = setUp(7);
    const send = options.send.getMockImplementation()!;
    options.send.mockImplementation(async (...args) => {
      pass(4 * 60 * 1000);
      return send(...args);
    });
    expect(await sendParts(options)).toBe(true);
    expect(options.renew).toHaveBeenCalled();
    expect(options.wait).not.toHaveBeenCalled();
    expect(sends.toSorted()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("gives up when nothing arrives any more", async () => {
    const { options } = setUp(2);
    options.send.mockImplementation(async () => false);
    expect(await sendParts(options)).toBe(false);
    expect(options.renew).toHaveBeenCalledTimes(4);
  });

  it("keeps trying while the server can't be reached either", async () => {
    const { options } = setUp(2);
    options.send.mockImplementationOnce(async () => false);
    options.renew.mockRejectedValueOnce(new Error("offline"));
    expect(await sendParts(options)).toBe(true);
  });

  it("stops when the server no longer knows the upload", async () => {
    const { options } = setUp(2);
    options.send.mockImplementation(async () => false);
    options.renew.mockResolvedValue(null);
    expect(await sendParts(options)).toBe(false);
    expect(options.renew).toHaveBeenCalledTimes(1);
  });

  it("stops when cancelled", async () => {
    const { options, sends } = setUp(9);
    options.isCancelled.mockImplementation(() => sends.length >= 3);
    expect(await sendParts(options)).toBe(false);
    expect(sends).toHaveLength(3);
    expect(options.renew).not.toHaveBeenCalled();
  });
});
