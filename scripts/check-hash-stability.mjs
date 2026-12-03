// SPDX-License-Identifier: MIT
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const distAssetsDir = path.join(repoRoot, "apps", "web", "dist", "assets");
const probeFile = path.join(repoRoot, "apps", "web", "src", "App.tsx");

function runBuild() {
  const res =
    process.platform === "win32"
      ? spawnSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", "npm run build"], {
          cwd: repoRoot,
          stdio: "inherit",
        })
      : spawnSync("npm", ["run", "build"], {
          cwd: repoRoot,
          stdio: "inherit",
        });
  if (res.status !== 0) {
    throw new Error(`Build failed with exit code ${res.status ?? 1}`);
  }
}

function snapshotChunks(prefix) {
  if (!fs.existsSync(distAssetsDir)) {
    throw new Error(`Expected dist assets directory at ${distAssetsDir}`);
  }
  const map = new Map();
  for (const name of fs.readdirSync(distAssetsDir).sort()) {
    if (name.startsWith(prefix) && name.endsWith(".js")) {
      const bytes = fs.readFileSync(path.join(distAssetsDir, name));
      map.set(name, createHash("sha256").update(bytes).digest("hex"));
    }
  }
  return map;
}

const originalSource = fs.readFileSync(probeFile, "utf8");

try {
  console.log("[hash-stability] Build 1 (baseline)...");
  runBuild();
  const baselineVendor = snapshotChunks("vendor-");
  const baselineApp = snapshotChunks("index-");
  if (baselineVendor.size === 0) {
    throw new Error("No vendor-*.js chunks found in apps/web/dist/assets.");
  }
  if (baselineApp.size === 0) {
    throw new Error("No index-*.js entry chunk found in apps/web/dist/assets.");
  }

  console.log("[hash-stability] Applying 1-line app source edit...");
  const mutated = originalSource.replace(
    '<main class="shell-placeholder">',
    '<main class="shell-placeholder" data-hash-probe="1">',
  );
  if (mutated === originalSource) {
    throw new Error("Failed to apply probe mutation to App.tsx.");
  }
  fs.writeFileSync(probeFile, mutated, "utf8");

  console.log("[hash-stability] Build 2 (after 1-line app edit)...");
  runBuild();
  const afterVendor = snapshotChunks("vendor-");
  const afterApp = snapshotChunks("index-");

  const baselineKeys = [...baselineVendor.keys()];
  const afterKeys = [...afterVendor.keys()];
  if (JSON.stringify(baselineKeys) !== JSON.stringify(afterKeys)) {
    throw new Error(
      `Vendor chunk filenames changed!\n  Before: ${baselineKeys.join(", ")}\n  After:  ${afterKeys.join(", ")}`,
    );
  }
  for (const key of baselineKeys) {
    if (baselineVendor.get(key) !== afterVendor.get(key)) {
      throw new Error(`Vendor chunk content hash changed for ${key}!`);
    }
  }
  if (JSON.stringify([...baselineApp.entries()]) === JSON.stringify([...afterApp.entries()])) {
    throw new Error("Expected app entry chunk hash to change after 1-line edit, but it did not.");
  }

  console.log(
    `[hash-stability] PASS — app chunk changed (${[...baselineApp.keys()][0]} -> ${[...afterApp.keys()][0]}) while ${baselineVendor.size} vendor chunk(s) remained hash-stable: ${baselineKeys.join(", ")}`,
  );
} finally {
  fs.writeFileSync(probeFile, originalSource, "utf8");
}
