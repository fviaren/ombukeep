// Starts every browser test run with an empty database, outbox and photo folder
import { rmSync } from "node:fs";

for (const folder of [
  "node_modules/.cache/scrapbook-pglite-e2e",
  "node_modules/.cache/scrapbook-e2e-outbox",
  "node_modules/.cache/scrapbook-photos-e2e",
]) {
  rmSync(folder, { recursive: true, force: true });
}
