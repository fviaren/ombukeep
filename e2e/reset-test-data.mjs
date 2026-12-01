// Starts every browser test run with an empty database and outbox
import { rmSync } from "node:fs";

for (const folder of [
  "node_modules/.cache/scrapbook-pglite-e2e",
  "node_modules/.cache/scrapbook-e2e-outbox",
]) {
  rmSync(folder, { recursive: true, force: true });
}
