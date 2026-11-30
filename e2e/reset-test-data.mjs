// Starts every browser test run with an empty database and outbox
import { rmSync } from "node:fs";

for (const folder of [".pglite-e2e", ".e2e-outbox"]) {
  rmSync(folder, { recursive: true, force: true });
}
