import type { SignedUpload } from "@/server/storage/photo-storage";

type SendOptions = { onProgress?: (sent: number) => void; signal?: AbortSignal };

// Sends a file to a signed link, and says whether it arrived.
// XMLHttpRequest instead of fetch, because only it reports upload progress.
export const sendFile = (
  { url, headers }: SignedUpload,
  body: Blob,
  { onProgress = () => undefined, signal }: SendOptions = {},
) =>
  new Promise<boolean>((resolve) => {
    if (signal?.aborted) return resolve(false);
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);
    request.upload.addEventListener("progress", (event) => onProgress(event.loaded));
    request.addEventListener("load", () => {
      const arrived = request.status >= 200 && request.status < 300;
      if (arrived) onProgress(body.size);
      resolve(arrived);
    });
    request.addEventListener("error", () => resolve(false));
    request.addEventListener("abort", () => resolve(false));
    signal?.addEventListener("abort", () => request.abort(), { once: true });
    request.send(body);
  });
