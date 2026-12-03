// SPDX-License-Identifier: MIT
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getRuntimePackageInventory } from "./package-inventory.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

/**
 * Bundled non-npm static assets (fonts, icons, wasm) whose licenses must also appear
 * in THIRD_PARTY_NOTICES.txt even though npm metadata tools cannot see them.
 */
const BUNDLED_STATIC_ASSETS = [
  // Populated in Phase 2 when bundled fonts (e.g. Pretendard OFL) are added.
];

function readPkgMetadata(pkgName) {
  const pkgJsonPath = path.join(repoRoot, "node_modules", ...pkgName.split("/"), "package.json");
  if (!fs.existsSync(pkgJsonPath)) {
    return { license: "UNKNOWN", homepage: "" };
  }
  const meta = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
  const license =
    typeof meta.license === "string"
      ? meta.license
      : meta.license?.type || "UNKNOWN";
  const homepage =
    meta.homepage ||
    (typeof meta.repository === "string" ? meta.repository : meta.repository?.url || "");
  return { license, homepage };
}

function generateNotices() {
  const inventory = getRuntimePackageInventory("apps/web");
  const lines = [
    "THIRD-PARTY SOFTWARE NOTICES AND INFORMATION",
    "============================================",
    "",
    "Postapad bundles the following third-party open-source packages and static assets.",
    "",
    "1. Runtime npm Packages",
    "-----------------------",
  ];

  for (const spec of inventory) {
    const splitIdx = spec.lastIndexOf("@");
    const name = spec.slice(0, splitIdx);
    const version = spec.slice(splitIdx + 1);
    const { license, homepage } = readPkgMetadata(name);
    lines.push(`- ${name}@${version} (${license})${homepage ? ` — ${homepage}` : ""}`);
  }

  lines.push("", "2. Bundled Static Assets", "------------------------");
  if (BUNDLED_STATIC_ASSETS.length === 0) {
    lines.push("(None bundled yet.)");
  } else {
    for (const asset of BUNDLED_STATIC_ASSETS) {
      lines.push(`- ${asset.name} (${asset.license}) — ${asset.url}`);
    }
  }

  lines.push("");
  const outPath = path.join(repoRoot, "apps", "web", "public", "THIRD_PARTY_NOTICES.txt");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, lines.join("\n"), "utf8");
  console.log(`Generated ${path.relative(repoRoot, outPath)} (${inventory.length} runtime packages).`);
}

generateNotices();
