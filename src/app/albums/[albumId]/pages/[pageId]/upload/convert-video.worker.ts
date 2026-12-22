import type { ConvertResult } from "./convert-video";
import { convertVideo } from "./convert-video";

export type ConvertMessage =
  { type: "progress"; percent: number } | { type: "result"; result: ConvertResult };

const send = (message: ConvertMessage) => self.postMessage(message);

// Off the main thread, so the page stays responsive while a video converts
// (ADR 0006)
self.addEventListener("message", async (event: MessageEvent<File>) => {
  const result = await convertVideo(event.data, (percent) => send({ type: "progress", percent }));
  send({ type: "result", result });
});
