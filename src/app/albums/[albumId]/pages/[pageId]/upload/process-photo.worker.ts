import { processPhoto } from "./process-photo";

// Runs the decoding and encoding off the main thread, so the page stays
// responsive while photos are prepared (ADR 0005)
self.addEventListener("message", async (event: MessageEvent<File>) => {
  self.postMessage(await processPhoto(event.data));
});
