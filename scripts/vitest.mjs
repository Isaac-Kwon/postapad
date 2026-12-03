// SPDX-License-Identifier: MIT
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let repoRoot = path.resolve(__dirname, "..");

// Normalize Windows drive letter to uppercase to prevent Vitest duplicate module loading.
if (process.platform === "win32" && /^[a-z]:/.test(repoRoot)) {
  repoRoot = repoRoot[0].toUpperCase() + repoRoot.slice(1);
}

const vitestBin = path.join(repoRoot, "node_modules", "vitest", "vitest.mjs");
const result = spawnSync(process.execPath, [vitestBin, ...process.argv.slice(2)], {
  cwd: repoRoot,
  stdio: "inherit",
});

process.exit(result.status ?? 1);
