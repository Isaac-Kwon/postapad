// SPDX-License-Identifier: MIT
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const srcDir = path.join(repoRoot, "apps", "web", "src");
const localesDir = path.join(srcDir, "i18n", "locales");
const checkMode = process.argv.includes("--check");

function walkSourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkSourceFiles(full, out);
    } else if (
      (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) &&
      !entry.name.endsWith(".test.ts") &&
      !entry.name.endsWith(".test.tsx")
    ) {
      out.push(full);
    }
  }
  return out;
}

const T_CALL_RE = /\bt\(\s*(["'])([a-zA-Z0-9._-]+)\1\s*,\s*(["'])((?:\\.|(?!\3).)*)\3\s*(?:,|\))/g;

function unescapeLiteral(raw, quote) {
  return raw
    .replaceAll(`\\${quote}`, quote)
    .replaceAll("\\n", "\n")
    .replaceAll("\\t", "\t")
    .replaceAll("\\\\", "\\");
}

function stripComments(source) {
  let out = "";
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < source.length) {
        const c = source[i];
        out += c;
        i += 1;
        if (c === "\\" && i < source.length) {
          out += source[i];
          i += 1;
        } else if (c === quote) {
          break;
        }
      }
      continue;
    }
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < source.length && source[i] !== "\n") i += 1;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) {
        i += 1;
      }
      i += 2;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function extractKeys() {
  const extracted = new Map();
  const conflicts = [];
  for (const file of walkSourceFiles(srcDir)) {
    const content = stripComments(fs.readFileSync(file, "utf8"));
    T_CALL_RE.lastIndex = 0;
    let match;
    while ((match = T_CALL_RE.exec(content)) !== null) {
      const key = match[2];
      const fallback = unescapeLiteral(match[4], match[3]);
      if (extracted.has(key) && extracted.get(key) !== fallback) {
        conflicts.push({
          key,
          existing: extracted.get(key),
          duplicate: fallback,
          file: path.relative(repoRoot, file),
        });
      }
      extracted.set(key, fallback);
    }
  }
  return { extracted, conflicts };
}

function sortRecord(mapOrObj) {
  const entries =
    mapOrObj instanceof Map ? [...mapOrObj.entries()] : Object.entries(mapOrObj);
  entries.sort(([a], [b]) => a.localeCompare(b));
  return Object.fromEntries(entries);
}

const { extracted, conflicts } = extractKeys();
if (conflicts.length > 0) {
  console.error("i18n fallback conflicts detected:");
  for (const c of conflicts) {
    console.error(`  - ${c.key} (${c.file}): "${c.existing}" vs "${c.duplicate}"`);
  }
  process.exit(1);
}

const enPath = path.join(localesDir, "en.json");
const expectedEn = sortRecord(extracted);
const expectedEnText = JSON.stringify(expectedEn, null, 2) + "\n";

let failed = false;

if (checkMode) {
  const actualEnText = fs.existsSync(enPath) ? fs.readFileSync(enPath, "utf8") : "";
  if (actualEnText !== expectedEnText) {
    console.error("apps/web/src/i18n/locales/en.json is out of sync. Run `npm run i18n:extract`.");
    failed = true;
  }
} else {
  fs.mkdirSync(localesDir, { recursive: true });
  fs.writeFileSync(enPath, expectedEnText, "utf8");
  console.log(`Updated en.json with ${extracted.size} key(s).`);
}

for (const entry of fs.readdirSync(localesDir, { withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith(".json") || entry.name === "en.json") {
    continue;
  }
  const localePath = path.join(localesDir, entry.name);
  const localeObj = JSON.parse(fs.readFileSync(localePath, "utf8"));
  const localeKeys = new Set(Object.keys(localeObj));
  const missing = [...extracted.keys()].filter((k) => !localeKeys.has(k));
  const stale = [...localeKeys].filter((k) => !extracted.has(k));

  if (missing.length > 0 || stale.length > 0) {
    console.error(`Locale ${entry.name} mismatch:`);
    if (missing.length > 0) console.error(`  Missing keys: ${missing.join(", ")}`);
    if (stale.length > 0) console.error(`  Unused keys: ${stale.join(", ")}`);
    failed = true;
  }
}

if (failed) {
  process.exit(1);
}

console.log(`i18n check passed (${extracted.size} key(s) verified).`);
