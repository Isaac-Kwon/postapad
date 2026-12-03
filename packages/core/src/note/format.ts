// SPDX-License-Identifier: MIT

/**
 * Pure, deterministic, language-independent note serialization and parsing
 * for Postapad's dual metadata formats (`frontmatter` and `sidecar`).
 *
 * INVARIANT: Never call `t()` here. Exported files must be byte-identical
 * regardless of UI language.
 */

import { createUlid, isValidUlid } from "../ulid.js";
import {
  CODE_FORMAT_MODES,
  NOTE_COLORS,
  NOTE_SHAPES,
  type CodeFormatMode,
  type ExportHistoryEntry,
  type MetadataFormat,
  type NoteColor,
  type NoteMeta,
  type NoteRecord,
  type NoteShape,
  type SerializedNoteBundle,
} from "./types.js";

const KNOWN_META_KEYS = new Set<string>([
  "id",
  "title",
  "created",
  "updated",
  "topics",
  "group",
  "color",
  "shape",
  "codeMode",
  "formatVersion",
  "sourceFile",
  "authors",
  "exportHistory",
  "revHash",
  "prevHash",
]);

const COLOR_SET = new Set<string>(NOTE_COLORS);
const SHAPE_SET = new Set<string>(NOTE_SHAPES);
const CODE_MODE_SET = new Set<string>(CODE_FORMAT_MODES);

const YAML_INDICATOR_START = /^[?:,\[\]{}#&*!|>'"%@`-]/;
const YAML_KEYWORD = /^(?:true|false|yes|no|on|off|null|~)$/i;
const YAML_NUMBER =
  /^[+-]?(?:0[xX][0-9a-fA-F]+|0[oO][0-7]+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|\.inf|\.nan)$/i;
const STRICT_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;
const TOP_LEVEL_KV = /^([A-Za-z0-9_.-]+):(?:\s(.*))?$/;
const INDENTED_KV = /^(\s+)([A-Za-z0-9_.-]+):(?:\s(.*))?$/;
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface ExportNoteOptions {
  format?: MetadataFormat;
  author?: string;
  exportDate?: string;
  recordExportHistory?: boolean;
}

export interface ImportNoteInput {
  markdown: string;
  sidecarJson?: string;
  filename?: string;
}

export interface ImportNoteResult {
  note: NoteRecord;
  detectedFormat: MetadataFormat | "plain";
  warnings: string[];
}

export function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

/**
 * Produce a deterministic, filesystem-safe slug from a note title.
 * Preserves Unicode letters and numbers (including Korean) without locale-dependent calls.
 */
export function slugifyTitle(title: string): string {
  const normalized = title
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}-]+/gu, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!normalized) {
    return "untitled";
  }

  const truncated = Array.from(normalized)
    .slice(0, 64)
    .join("")
    .replace(/-+$/g, "");

  return truncated || "untitled";
}

function normalizeDateOnly(rawDate: string): string {
  const trimmed = rawDate.trim();
  if (DATE_ONLY_PATTERN.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.length >= 10 && DATE_ONLY_PATTERN.test(trimmed.slice(0, 10))) {
    return trimmed.slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

/**
 * Merge a new export event into existing history.
 * Entries with the same author and calendar date (YYYY-MM-DD) merge into a single entry.
 */
export function mergeExportHistory(
  existing: readonly ExportHistoryEntry[],
  author: string,
  date: string,
): ExportHistoryEntry[] {
  const result: ExportHistoryEntry[] = [];
  const seen = new Set<string>();

  for (const entry of existing) {
    const cleanAuthor = entry.author.trim();
    const cleanDate = normalizeDateOnly(entry.date);
    if (!cleanAuthor) continue;
    const key = `${cleanAuthor}\u0000${cleanDate}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push({ author: cleanAuthor, date: cleanDate });
    }
  }

  const nextAuthor = author.trim();
  if (nextAuthor) {
    const nextDate = normalizeDateOnly(date);
    const key = `${nextAuthor}\u0000${nextDate}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push({ author: nextAuthor, date: nextDate });
    }
  }

  return result;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPlainSafeYamlString(value: string): boolean {
  if (value.length === 0) return false;
  if (value.trim() !== value) return false;
  if (/[\r\n\t\x00-\x1f\x7f]/.test(value)) return false;
  if (YAML_INDICATOR_START.test(value)) return false;
  if (value.includes(": ") || value.includes(" #") || value.endsWith(":")) return false;
  if (value === "---" || value === "...") return false;
  if (YAML_KEYWORD.test(value)) return false;
  if (YAML_NUMBER.test(value)) return false;
  return true;
}

function formatYamlScalar(value: unknown): string {
  if (value === null || value === undefined) {
    return "null";
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "null";
  }
  if (typeof value === "string") {
    return isPlainSafeYamlString(value) ? value : JSON.stringify(value);
  }
  return JSON.stringify(value);
}

function formatYamlField(key: string, value: unknown): string[] {
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return [`${key}: []`];
    }
    const allPrimitives = value.every(
      (item) =>
        item === null ||
        typeof item === "string" ||
        typeof item === "number" ||
        typeof item === "boolean",
    );
    if (allPrimitives) {
      const lines = [`${key}:`];
      for (const item of value) {
        lines.push(`  - ${formatYamlScalar(item)}`);
      }
      return lines;
    }

    const allFlatObjects = value.every(
      (item) =>
        isPlainRecord(item) &&
        Object.keys(item).length > 0 &&
        Object.values(item).every(
          (v) =>
            v === null ||
            typeof v === "string" ||
            typeof v === "number" ||
            typeof v === "boolean",
        ),
    );
    if (allFlatObjects) {
      const lines = [`${key}:`];
      for (const item of value as Record<string, unknown>[]) {
        const entries = Object.entries(item);
        entries.forEach(([subKey, subVal], index) => {
          const prefix = index === 0 ? "  - " : "    ";
          lines.push(`${prefix}${subKey}: ${formatYamlScalar(subVal)}`);
        });
      }
      return lines;
    }

    return [`${key}: ${JSON.stringify(value)}`];
  }

  if (isPlainRecord(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) {
      return [`${key}: {}`];
    }
    const allScalarValues = entries.every(
      ([, v]) =>
        v === null ||
        typeof v === "string" ||
        typeof v === "number" ||
        typeof v === "boolean",
    );
    if (allScalarValues) {
      const lines = [`${key}:`];
      for (const [subKey, subVal] of entries.sort(([a], [b]) => a.localeCompare(b))) {
        lines.push(`  ${subKey}: ${formatYamlScalar(subVal)}`);
      }
      return lines;
    }
    return [`${key}: ${JSON.stringify(value)}`];
  }

  return [`${key}: ${formatYamlScalar(value)}`];
}

function serializeFrontmatter(meta: NoteMeta): string {
  const lines: string[] = [];

  lines.push(...formatYamlField("id", meta.id));
  lines.push(...formatYamlField("title", meta.title));
  lines.push(...formatYamlField("created", meta.created));
  lines.push(...formatYamlField("updated", meta.updated));
  lines.push(...formatYamlField("topics", meta.topics));
  lines.push(...formatYamlField("group", meta.group));
  lines.push(...formatYamlField("color", meta.color));
  lines.push(...formatYamlField("shape", meta.shape));
  lines.push(...formatYamlField("codeMode", meta.codeMode));
  lines.push(...formatYamlField("formatVersion", meta.formatVersion));

  if (meta.sourceFile !== undefined) {
    lines.push(...formatYamlField("sourceFile", meta.sourceFile));
  }
  if (meta.authors && meta.authors.length > 0) {
    lines.push(...formatYamlField("authors", meta.authors));
  }
  if (meta.exportHistory && meta.exportHistory.length > 0) {
    lines.push("exportHistory:");
    for (const entry of meta.exportHistory) {
      lines.push(`  - author: ${formatYamlScalar(entry.author)}`);
      lines.push(`    date: ${formatYamlScalar(entry.date)}`);
    }
  }
  if (meta.revHash !== undefined) {
    lines.push(...formatYamlField("revHash", meta.revHash));
  }
  if (meta.prevHash !== undefined) {
    lines.push(...formatYamlField("prevHash", meta.prevHash));
  }

  if (meta.unknownFields) {
    const extraKeys = Object.keys(meta.unknownFields)
      .filter((k) => !KNOWN_META_KEYS.has(k) && meta.unknownFields?.[k] !== undefined)
      .sort((a, b) => a.localeCompare(b));
    for (const key of extraKeys) {
      lines.push(...formatYamlField(key, meta.unknownFields[key]));
    }
  }

  return lines.join("\n");
}

function serializeSidecarJson(meta: NoteMeta): string {
  const payload: Record<string, unknown> = {
    id: meta.id,
    title: meta.title,
    created: meta.created,
    updated: meta.updated,
    topics: [...meta.topics],
    group: meta.group,
    color: meta.color,
    shape: meta.shape,
    codeMode: meta.codeMode,
    formatVersion: meta.formatVersion,
  };

  if (meta.sourceFile !== undefined) {
    payload.sourceFile = meta.sourceFile;
  }
  if (meta.authors && meta.authors.length > 0) {
    payload.authors = [...meta.authors];
  }
  if (meta.exportHistory && meta.exportHistory.length > 0) {
    payload.exportHistory = meta.exportHistory.map((e) => ({
      author: e.author,
      date: e.date,
    }));
  }
  if (meta.revHash !== undefined) {
    payload.revHash = meta.revHash;
  }
  if (meta.prevHash !== undefined) {
    payload.prevHash = meta.prevHash;
  }

  if (meta.unknownFields) {
    const extraKeys = Object.keys(meta.unknownFields)
      .filter((k) => !KNOWN_META_KEYS.has(k) && meta.unknownFields?.[k] !== undefined)
      .sort((a, b) => a.localeCompare(b));
    for (const key of extraKeys) {
      payload[key] = meta.unknownFields[key];
    }
  }

  return `${JSON.stringify(payload, null, 2)}\n`;
}

function splitFlowItems(inner: string): string[] {
  const items: string[] = [];
  let current = "";
  let inSingle = false;
  let inDouble = false;
  let escaped = false;
  let depth = 0;

  for (let i = 0; i < inner.length; i++) {
    const ch = inner.charAt(i);
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (inDouble && ch === "\\") {
      current += ch;
      escaped = true;
      continue;
    }
    if (!inSingle && ch === '"') {
      inDouble = !inDouble;
      current += ch;
      continue;
    }
    if (!inDouble && ch === "'") {
      if (inSingle && inner.charAt(i + 1) === "'") {
        current += "''";
        i++;
        continue;
      }
      inSingle = !inSingle;
      current += ch;
      continue;
    }
    if (!inSingle && !inDouble) {
      if (ch === "[" || ch === "{") {
        depth++;
      } else if (ch === "]" || ch === "}") {
        depth = Math.max(0, depth - 1);
      } else if (ch === "," && depth === 0) {
        items.push(current.trim());
        current = "";
        continue;
      }
    }
    current += ch;
  }

  if (current.trim().length > 0) {
    items.push(current.trim());
  }
  return items;
}

function parseYamlScalar(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return "";
  }

  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    try {
      return JSON.parse(trimmed) as string;
    } catch {
      return trimmed
        .slice(1, -1)
        .replace(/\\n/g, "\n")
        .replace(/\\r/g, "\r")
        .replace(/\\t/g, "\t")
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, "\\");
    }
  }

  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }

  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    try {
      return JSON.parse(trimmed) as unknown[];
    } catch {
      const inner = trimmed.slice(1, -1).trim();
      if (!inner) return [];
      return splitFlowItems(inner).map((item) => parseYamlScalar(item));
    }
  }

  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      return JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      const inner = trimmed.slice(1, -1).trim();
      if (!inner) return {};
      const obj: Record<string, unknown> = {};
      for (const part of splitFlowItems(inner)) {
        const colonIdx = part.indexOf(":");
        if (colonIdx > 0) {
          const k = part.slice(0, colonIdx).trim().replace(/^["']|["']$/g, "");
          const v = part.slice(colonIdx + 1).trim();
          obj[k] = parseYamlScalar(v);
        }
      }
      return obj;
    }
  }

  if (trimmed === "null" || trimmed === "~") {
    return null;
  }
  if (trimmed === "true") {
    return true;
  }
  if (trimmed === "false") {
    return false;
  }
  if (STRICT_NUMBER.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) {
      return num;
    }
  }

  return trimmed;
}

interface ParsedYamlResult {
  data: Record<string, unknown>;
  warnings: string[];
  parsedEntryCount: number;
}

function parseFrontmatterYaml(yamlText: string): ParsedYamlResult {
  const data: Record<string, unknown> = {};
  const warnings: string[] = [];
  let parsedEntryCount = 0;

  const lines = yamlText.split("\n");
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      i++;
      continue;
    }

    const match = TOP_LEVEL_KV.exec(line);
    if (!match) {
      warnings.push(`Ignored malformed frontmatter line ${i + 1}.`);
      i++;
      continue;
    }

    const key = match[1]!;
    const inlineValue = match[2];
    parsedEntryCount++;

    if (inlineValue !== undefined && inlineValue.trim() !== "") {
      data[key] = parseYamlScalar(inlineValue);
      i++;
      continue;
    }

    // Parse indented block value (sequence or mapping) on subsequent lines.
    i++;
    const blockLines: string[] = [];
    while (i < lines.length) {
      const nextLine = lines[i] ?? "";
      const nextTrimmed = nextLine.trim();
      if (!nextTrimmed || nextTrimmed.startsWith("#")) {
        i++;
        continue;
      }
      if (!/^\s+/.test(nextLine)) {
        break;
      }
      blockLines.push(nextLine);
      i++;
    }

    if (blockLines.length === 0) {
      data[key] = "";
      continue;
    }

    const firstBlockLine = blockLines[0] ?? "";
    if (/^\s*-\s/.test(firstBlockLine) || /^\s*-$/.test(firstBlockLine)) {
      const items: unknown[] = [];
      let b = 0;
      while (b < blockLines.length) {
        const bLine = blockLines[b] ?? "";
        const itemMatch = /^(\s*)-\s*(.*)$/.exec(bLine);
        if (!itemMatch) {
          warnings.push(`Ignored unexpected list continuation under "${key}".`);
          b++;
          continue;
        }
        const dashIndent = itemMatch[1]!.length;
        const rest = itemMatch[2]!.trim();

        const isQuoted = rest.startsWith('"') || rest.startsWith("'");
        const objKv = !isQuoted ? TOP_LEVEL_KV.exec(rest) : null;

        if (objKv) {
          const itemObj: Record<string, unknown> = {};
          const firstSubKey = objKv[1]!;
          const firstSubVal = objKv[2] ?? "";
          itemObj[firstSubKey] = parseYamlScalar(firstSubVal);
          b++;

          while (b < blockLines.length) {
            const subLine = blockLines[b] ?? "";
            const subMatch = INDENTED_KV.exec(subLine);
            if (subMatch && subMatch[1]!.length > dashIndent && !/^\s*-/.test(subLine)) {
              itemObj[subMatch[2]!] = parseYamlScalar(subMatch[3] ?? "");
              b++;
            } else {
              break;
            }
          }
          items.push(itemObj);
        } else {
          items.push(parseYamlScalar(rest));
          b++;
        }
      }
      data[key] = items;
    } else {
      const nestedObj: Record<string, unknown> = {};
      for (const bLine of blockLines) {
        const subMatch = INDENTED_KV.exec(bLine);
        if (subMatch) {
          nestedObj[subMatch[2]!] = parseYamlScalar(subMatch[3] ?? "");
        } else {
          warnings.push(`Ignored malformed nested field under "${key}".`);
        }
      }
      data[key] = nestedObj;
    }
  }

  return { data, warnings, parsedEntryCount };
}

function inferTitleFromBody(body: string, filename?: string): string {
  const lines = body.split("\n");
  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;

  for (const line of lines) {
    const fenceMatch = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1]!;
      if (!inFence) {
        inFence = true;
        fenceChar = marker.charAt(0);
        fenceLen = marker.length;
      } else if (marker.charAt(0) === fenceChar && marker.length >= fenceLen) {
        inFence = false;
      }
      continue;
    }

    if (!inFence) {
      const headingMatch = /^#\s+(.+?)\s*#*$/.exec(line);
      if (headingMatch && headingMatch[1]?.trim()) {
        return headingMatch[1].trim();
      }
    }
  }

  if (filename) {
    const base = filename.replace(/\\/g, "/").split("/").pop() ?? "";
    const withoutExt = base.replace(/\.(?:md|markdown|txt)$/i, "").trim();
    if (withoutExt) {
      return withoutExt;
    }
  }

  return "Untitled";
}

function normalizeNoteMeta(
  raw: Record<string, unknown>,
  fallbackTitle: string,
  nowIso: string,
  warnings: string[],
): NoteMeta {
  let id: string;
  if (typeof raw.id === "string" && raw.id.trim().length > 0) {
    id = raw.id.trim();
    if (!isValidUlid(id)) {
      warnings.push(`Note id "${id}" is not a canonical ULID; preserving existing value.`);
    }
  } else {
    if (raw.id !== undefined) {
      warnings.push("Invalid note id; generated a new ULID.");
    }
    id = createUlid();
  }

  let title: string;
  if (typeof raw.title === "string") {
    title = raw.title;
  } else {
    if (raw.title !== undefined) {
      warnings.push("Invalid title field; inferred title from content.");
    }
    title = fallbackTitle;
  }

  let created: string;
  if (typeof raw.created === "string" && raw.created.trim().length > 0) {
    created = raw.created.trim();
  } else {
    if (raw.created !== undefined) {
      warnings.push("Invalid created timestamp; defaulted to current time.");
    }
    created = nowIso;
  }

  let updated: string;
  if (typeof raw.updated === "string" && raw.updated.trim().length > 0) {
    updated = raw.updated.trim();
  } else {
    if (raw.updated !== undefined) {
      warnings.push("Invalid updated timestamp; defaulted to created time.");
    }
    updated = created;
  }

  const topics: string[] = [];
  if (Array.isArray(raw.topics)) {
    for (const item of raw.topics) {
      if (typeof item === "string" && item.trim().length > 0) {
        topics.push(item);
      } else if (typeof item === "number" || typeof item === "boolean") {
        topics.push(String(item));
      } else {
        warnings.push("Skipped non-string item in topics.");
      }
    }
  } else if (raw.topics !== undefined) {
    warnings.push("Invalid topics field; defaulted to empty list.");
  }

  let group = "inbox";
  if (typeof raw.group === "string" && raw.group.trim().length > 0) {
    group = raw.group;
  } else if (raw.group !== undefined) {
    warnings.push('Invalid group field; defaulted to "inbox".');
  }

  let color: NoteColor = "default";
  if (typeof raw.color === "string" && COLOR_SET.has(raw.color)) {
    color = raw.color as NoteColor;
  } else if (raw.color !== undefined) {
    warnings.push(`Unknown note color "${String(raw.color)}"; defaulted to "default".`);
  }

  let shape: NoteShape = "rounded";
  if (typeof raw.shape === "string" && SHAPE_SET.has(raw.shape)) {
    shape = raw.shape as NoteShape;
  } else if (raw.shape !== undefined) {
    warnings.push(`Unknown note shape "${String(raw.shape)}"; defaulted to "rounded".`);
  }

  let codeMode: CodeFormatMode = "markdown";
  if (typeof raw.codeMode === "string" && CODE_MODE_SET.has(raw.codeMode)) {
    codeMode = raw.codeMode as CodeFormatMode;
  } else if (raw.codeMode !== undefined) {
    warnings.push(`Unknown codeMode "${String(raw.codeMode)}"; defaulted to "markdown".`);
  }

  if (raw.formatVersion !== undefined && raw.formatVersion !== 1) {
    warnings.push(
      `Unsupported formatVersion "${String(raw.formatVersion)}"; normalized to 1.`,
    );
  }

  const meta: NoteMeta = {
    id,
    title,
    created,
    updated,
    topics,
    group,
    color,
    shape,
    codeMode,
    formatVersion: 1,
  };

  if (typeof raw.sourceFile === "string" && raw.sourceFile.length > 0) {
    meta.sourceFile = raw.sourceFile;
  } else if (raw.sourceFile !== undefined) {
    warnings.push("Ignored non-string sourceFile field.");
  }

  if (Array.isArray(raw.authors)) {
    const authors: string[] = [];
    for (const a of raw.authors) {
      if (typeof a === "string" && a.trim().length > 0) {
        if (!authors.includes(a)) {
          authors.push(a);
        }
      } else {
        warnings.push("Skipped invalid entry in authors.");
      }
    }
    if (authors.length > 0) {
      meta.authors = authors;
    }
  } else if (raw.authors !== undefined) {
    warnings.push("Ignored non-array authors field.");
  }

  if (Array.isArray(raw.exportHistory)) {
    const entries: ExportHistoryEntry[] = [];
    for (const item of raw.exportHistory) {
      if (
        isPlainRecord(item) &&
        typeof item.author === "string" &&
        item.author.trim().length > 0 &&
        typeof item.date === "string" &&
        item.date.trim().length > 0
      ) {
        entries.push({
          author: item.author.trim(),
          date: normalizeDateOnly(item.date),
        });
      } else {
        warnings.push("Skipped malformed entry in exportHistory.");
      }
    }
    if (entries.length > 0) {
      meta.exportHistory = entries;
    }
  } else if (raw.exportHistory !== undefined) {
    warnings.push("Ignored non-array exportHistory field.");
  }

  if (typeof raw.revHash === "string" && raw.revHash.length > 0) {
    meta.revHash = raw.revHash;
  } else if (raw.revHash !== undefined) {
    warnings.push("Ignored non-string revHash field.");
  }

  if (typeof raw.prevHash === "string" && raw.prevHash.length > 0) {
    meta.prevHash = raw.prevHash;
  } else if (raw.prevHash !== undefined) {
    warnings.push("Ignored non-string prevHash field.");
  }

  const unknownFields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!KNOWN_META_KEYS.has(key) && value !== undefined) {
      unknownFields[key] = value;
    }
  }
  if (Object.keys(unknownFields).length > 0) {
    meta.unknownFields = unknownFields;
  }

  return meta;
}

/**
 * Serialize a note into deterministic `frontmatter` or `sidecar` export bundle.
 * Never mutates the input NoteRecord.
 */
export function exportNote(
  note: NoteRecord,
  options: ExportNoteOptions = {},
): SerializedNoteBundle {
  const format: MetadataFormat = options.format ?? "frontmatter";
  const body = normalizeLineEndings(note.body);

  const meta: NoteMeta = {
    ...note.meta,
    topics: [...note.meta.topics],
    formatVersion: 1,
    ...(note.meta.authors ? { authors: [...note.meta.authors] } : {}),
    ...(note.meta.exportHistory
      ? { exportHistory: note.meta.exportHistory.map((e) => ({ ...e })) }
      : {}),
    ...(note.meta.unknownFields
      ? { unknownFields: { ...note.meta.unknownFields } }
      : {}),
  };

  if (options.recordExportHistory && options.author && options.author.trim().length > 0) {
    const cleanAuthor = options.author.trim();
    const date = options.exportDate
      ? normalizeDateOnly(options.exportDate)
      : new Date().toISOString().slice(0, 10);

    meta.exportHistory = mergeExportHistory(meta.exportHistory ?? [], cleanAuthor, date);

    const existingAuthors = meta.authors ? [...meta.authors] : [];
    if (!existingAuthors.includes(cleanAuthor)) {
      existingAuthors.push(cleanAuthor);
    }
    meta.authors = existingAuthors;
  }

  const baseName = `${slugifyTitle(meta.title)}--${meta.id.slice(-6)}`;
  const filename = `${baseName}.md`;

  if (format === "sidecar") {
    return {
      format: "sidecar",
      filename,
      markdown: body,
      sidecarFilename: `${baseName}.meta.json`,
      sidecarJson: serializeSidecarJson(meta),
    };
  }

  const yaml = serializeFrontmatter(meta);
  const markdown = `---\n${yaml}\n---\n${body}`;

  return {
    format: "frontmatter",
    filename,
    markdown,
  };
}

/**
 * Auto-detect and import a note from sidecar JSON + Markdown, YAML frontmatter Markdown,
 * or plain Markdown/text. Resilient to malformed input (never throws).
 */
export function importNote(input: ImportNoteInput): ImportNoteResult {
  const warnings: string[] = [];
  const normalizedMarkdown = normalizeLineEndings(input.markdown);
  const nowIso = new Date().toISOString();

  // 1. Prefer valid sidecar metadata when provided.
  if (input.sidecarJson !== undefined) {
    try {
      const parsed: unknown = JSON.parse(input.sidecarJson);
      if (isPlainRecord(parsed)) {
        const fallbackTitle = inferTitleFromBody(normalizedMarkdown, input.filename);
        const meta = normalizeNoteMeta(parsed, fallbackTitle, nowIso, warnings);
        return {
          note: {
            meta,
            body: normalizedMarkdown,
          },
          detectedFormat: "sidecar",
          warnings,
        };
      }
      warnings.push("Sidecar JSON must be an object; falling back to Markdown detection.");
    } catch {
      warnings.push("Malformed sidecar JSON; falling back to Markdown detection.");
    }
  }

  // 2. Check for YAML frontmatter block starting on line 1.
  if (normalizedMarkdown.startsWith("---\n") || normalizedMarkdown === "---") {
    const lines = normalizedMarkdown.split("\n");
    let closingIndex = -1;
    for (let i = 1; i < lines.length; i++) {
      if (lines[i] === "---") {
        closingIndex = i;
        break;
      }
    }

    if (closingIndex !== -1) {
      const yamlBlock = lines.slice(1, closingIndex).join("\n");
      const body = lines.slice(closingIndex + 1).join("\n");
      const parsedYaml = parseFrontmatterYaml(yamlBlock);

      if (parsedYaml.parsedEntryCount > 0 || yamlBlock.trim() === "") {
        warnings.push(...parsedYaml.warnings);
        const fallbackTitle = inferTitleFromBody(body, input.filename);
        const meta = normalizeNoteMeta(parsedYaml.data, fallbackTitle, nowIso, warnings);
        return {
          note: {
            meta,
            body,
          },
          detectedFormat: "frontmatter",
          warnings,
        };
      }

      warnings.push(
        "Frontmatter block contained no valid fields; importing document as plain Markdown.",
      );
    } else if (lines.length > 1 && TOP_LEVEL_KV.test(lines[1] ?? "")) {
      warnings.push(
        "Unclosed frontmatter block; importing document as plain Markdown.",
      );
    }
  }

  // 3. Plain Markdown / text fallback.
  const title = inferTitleFromBody(normalizedMarkdown, input.filename);
  const meta: NoteMeta = {
    id: createUlid(),
    title,
    created: nowIso,
    updated: nowIso,
    topics: [],
    group: "inbox",
    color: "default",
    shape: "rounded",
    codeMode: "markdown",
    formatVersion: 1,
    ...(input.filename ? { sourceFile: input.filename } : {}),
  };

  return {
    note: {
      meta,
      body: normalizedMarkdown,
    },
    detectedFormat: "plain",
    warnings,
  };
}
