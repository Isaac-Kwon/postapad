// SPDX-License-Identifier: MIT
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

/**
 * Extracts sorted runtime npm dependency `name@version` entries (including transitive
 * runtime dependencies, excluding dev/optional/workspace packages) for a target workspace.
 */
export function getRuntimePackageInventory(workspaceRelPath = "apps/web") {
  const lockPath = path.join(repoRoot, "package-lock.json");
  if (!fs.existsSync(lockPath)) {
    throw new Error("package-lock.json not found. Run `npm install` first.");
  }
  const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
  const packages = lock.packages ?? {};
  const workspaceEntry = packages[workspaceRelPath];
  if (!workspaceEntry) {
    throw new Error(`Workspace "${workspaceRelPath}" not found in package-lock.json.`);
  }

  const visited = new Set();
  const result = new Set();
  const queue = Object.keys(workspaceEntry.dependencies ?? {});

  while (queue.length > 0) {
    const depName = queue.shift();
    if (!depName || visited.has(depName)) continue;
    visited.add(depName);

    const candidateKeys = [
      `${workspaceRelPath}/node_modules/${depName}`,
      `node_modules/${depName}`,
    ];
    let entry;
    let matchedKey;
    for (const key of candidateKeys) {
      if (packages[key]) {
        entry = packages[key];
        matchedKey = key;
        break;
      }
    }
    if (!entry) continue;
    if (entry.link) {
      const target = packages[entry.resolved];
      if (target?.dependencies) {
        queue.push(...Object.keys(target.dependencies));
      }
      continue;
    }
    if (entry.dev || entry.optional) continue;
    if (entry.version) {
      result.add(`${depName}@${entry.version}`);
    }
    for (const subDep of Object.keys(entry.dependencies ?? {})) {
      if (!visited.has(subDep)) {
        queue.push(subDep);
      }
    }
    void matchedKey;
  }

  return [...result].sort((a, b) => a.localeCompare(b));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = process.argv[2] || "apps/web";
  console.log(JSON.stringify(getRuntimePackageInventory(target), null, 2));
}
