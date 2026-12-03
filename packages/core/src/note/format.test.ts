// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import MarkdownIt from "markdown-it";
import { describe, expect, it } from "vitest";
import {
  exportNote,
  importNote,
  mergeExportHistory,
  slugifyTitle,
} from "./format.js";
import type { NoteRecord } from "./types.js";
import { isValidUlid } from "../ulid.js";

const FIXTURE_PATH = resolve(process.cwd(), "fixtures/sample-note.md");
const mdParser = new MarkdownIt("commonmark");

function makeNote(overrides: Partial<NoteRecord> & { body?: string } = {}): NoteRecord {
  return {
    meta: {
      id: "01J00000000000000000000001",
      title: "Sample Postapad Note",
      created: "2026-12-03T10:00:00Z",
      updated: "2026-12-03T10:00:00Z",
      topics: ["sample", "fixture"],
      group: "inbox",
      color: "default",
      shape: "rounded",
      codeMode: "markdown",
      formatVersion: 1,
      ...(overrides.meta ?? {}),
    },
    body: overrides.body ?? "\n# Sample Postapad Note\n\nBody text.\n",
  };
}

describe("note serialization & round-trip (AC-101)", () => {
  it("imports fixtures/sample-note.md and round-trips byte-identically in both frontmatter and sidecar formats", () => {
    const fixtureContent = readFileSync(FIXTURE_PATH, "utf8");
    const imported = importNote({
      markdown: fixtureContent,
      filename: "sample-note.md",
    });

    expect(imported.detectedFormat).toBe("frontmatter");
    expect(imported.warnings).toEqual([]);
    expect(imported.note.meta.id).toBe("01J00000000000000000000001");
    expect(imported.note.meta.title).toBe("Sample Postapad Note");
    expect(imported.note.meta.topics).toEqual(["sample", "fixture"]);
    expect(imported.note.meta.group).toBe("inbox");
    expect(imported.note.meta.codeMode).toBe("markdown");

    // Frontmatter round-trip: export(import(exported)) === exported
    const fmExport1 = exportNote(imported.note, { format: "frontmatter" });
    const fmImport2 = importNote({
      markdown: fmExport1.markdown,
      filename: fmExport1.filename,
    });
    const fmExport2 = exportNote(fmImport2.note, { format: "frontmatter" });

    expect(fmImport2.detectedFormat).toBe("frontmatter");
    expect(fmImport2.warnings).toEqual([]);
    expect(fmExport2.markdown).toBe(fmExport1.markdown);
    expect(fmExport2.filename).toBe("sample-postapad-note--000001.md");

    // Sidecar round-trip: export(import(exported)) === exported
    const scExport1 = exportNote(imported.note, { format: "sidecar" });
    const scImport2 = importNote({
      markdown: scExport1.markdown,
      sidecarJson: scExport1.sidecarJson,
      filename: scExport1.filename,
    });
    const scExport2 = exportNote(scImport2.note, { format: "sidecar" });

    expect(scImport2.detectedFormat).toBe("sidecar");
    expect(scImport2.warnings).toEqual([]);
    expect(scExport2.markdown).toBe(scExport1.markdown);
    expect(scExport2.sidecarJson).toBe(scExport1.sidecarJson);
    expect(scExport2.sidecarFilename).toBe("sample-postapad-note--000001.meta.json");

    // CommonMark AST verification on fixture body
    const tokens = mdParser.parse(fmImport2.note.body, {});
    const headingToken = tokens.find((t) => t.type === "heading_open");
    const listToken = tokens.find((t) => t.type === "bullet_list_open");
    const fenceToken = tokens.find((t) => t.type === "fence");

    expect(headingToken?.tag).toBe("h1");
    expect(listToken).toBeDefined();
    expect(fenceToken?.info.trim()).toBe("ts");
    expect(fenceToken?.content).toContain('const hello = "postapad";');
  });

  it("round-trips byte-identically with horizontal rules (---) inside body in both formats", () => {
    const body = [
      "---",
      "# Horizontal Rules Test",
      "",
      "Section 1",
      "",
      "---",
      "",
      "Section 2",
      "---",
      "",
    ].join("\n");

    const note = makeNote({ body });

    for (const format of ["frontmatter", "sidecar"] as const) {
      const first = exportNote(note, { format });
      const reimported = importNote({
        markdown: first.markdown,
        sidecarJson: first.sidecarJson,
      });
      const second = exportNote(reimported.note, { format });

      expect(reimported.detectedFormat).toBe(format);
      expect(reimported.warnings).toEqual([]);
      expect(reimported.note.body).toBe(body);
      expect(second.markdown).toBe(first.markdown);
      expect(second.sidecarJson).toBe(first.sidecarJson);
    }

    // Verify CommonMark AST sees horizontal rules (hr) and heading
    const tokens = mdParser.parse(body, {});
    const hrs = tokens.filter((t) => t.type === "hr");
    expect(hrs.length).toBeGreaterThanOrEqual(2);
  });

  it("round-trips byte-identically with unclosed code fences in both formats", () => {
    const body = [
      "# Unclosed Code Fence",
      "",
      "```ts",
      "export function keepAlive() {",
      "  return 'still open';",
      "// intentionally no closing fence",
    ].join("\n");

    const note = makeNote({ body });

    for (const format of ["frontmatter", "sidecar"] as const) {
      const first = exportNote(note, { format });
      const reimported = importNote({
        markdown: first.markdown,
        sidecarJson: first.sidecarJson,
      });
      const second = exportNote(reimported.note, { format });

      expect(reimported.note.body).toBe(body);
      expect(second.markdown).toBe(first.markdown);
      expect(second.sidecarJson).toBe(first.sidecarJson);
    }

    // CommonMark treats unclosed fences as extending to EOF
    const tokens = mdParser.parse(body, {});
    const fence = tokens.find((t) => t.type === "fence");
    expect(fence).toBeDefined();
    expect(fence?.info.trim()).toBe("ts");
    expect(fence?.content).toContain("// intentionally no closing fence");
  });

  it("round-trips Korean + English UTF-8, labels, checkboxes, and leading/trailing newlines", () => {
    const body = [
      "",
      "# 프로젝트 회의록 — Sprint 1",
      "",
      "[중요] [긴급] 릴리스 일정 확인 필요",
      "~~[긴급]~~ 완료된 항목 테스트",
      "",
      "- [ ] 한국어 IME 조합 확인",
      "- [x] English + 한글 UTF-8 round-trip 검증 🚀",
      "",
      "```markdown",
      "---",
      "nested: yaml-like",
      "---",
      "```",
      "",
      "",
    ].join("\n");

    const note = makeNote({
      meta: {
        ...makeNote().meta,
        title: "회의록: Sprint 1 [중요]",
        topics: ["한글", "Topic: Quoted", "v1.0"],
        unknownFields: {
          customFlag: true,
          customCount: 42,
          customNote: "preserve: me",
        },
      },
      body,
    });

    for (const format of ["frontmatter", "sidecar"] as const) {
      const first = exportNote(note, { format });
      const reimported = importNote({
        markdown: first.markdown,
        sidecarJson: first.sidecarJson,
      });
      const second = exportNote(reimported.note, { format });

      expect(reimported.warnings).toEqual([]);
      expect(reimported.note.body).toBe(body);
      expect(reimported.note.meta.title).toBe("회의록: Sprint 1 [중요]");
      expect(reimported.note.meta.topics).toEqual(["한글", "Topic: Quoted", "v1.0"]);
      expect(reimported.note.meta.unknownFields).toEqual({
        customFlag: true,
        customCount: 42,
        customNote: "preserve: me",
      });
      expect(second.markdown).toBe(first.markdown);
      expect(second.sidecarJson).toBe(first.sidecarJson);
    }

    // CommonMark AST verification for heading, list, and fenced code block
    const tokens = mdParser.parse(body, {});
    expect(tokens.some((t) => t.type === "heading_open" && t.tag === "h1")).toBe(true);
    expect(tokens.some((t) => t.type === "bullet_list_open")).toBe(true);
    expect(tokens.some((t) => t.type === "fence" && t.info.trim() === "markdown")).toBe(
      true,
    );
  });

  it("merges export history for same author on same day and tracks distinct authors", () => {
    const mergedSameDay = mergeExportHistory(
      [{ author: "Alice", date: "2026-12-03" }],
      "Alice",
      "2026-12-03T23:59:00Z",
    );
    expect(mergedSameDay).toEqual([{ author: "Alice", date: "2026-12-03" }]);

    const mergedNextDay = mergeExportHistory(mergedSameDay, "Alice", "2026-12-04");
    expect(mergedNextDay).toEqual([
      { author: "Alice", date: "2026-12-03" },
      { author: "Alice", date: "2026-12-04" },
    ]);

    const note = makeNote();
    const exp1 = exportNote(note, {
      format: "frontmatter",
      author: "Alice",
      exportDate: "2026-12-03",
      recordExportHistory: true,
    });
    const imp1 = importNote({ markdown: exp1.markdown });
    expect(imp1.note.meta.authors).toEqual(["Alice"]);
    expect(imp1.note.meta.exportHistory).toEqual([
      { author: "Alice", date: "2026-12-03" },
    ]);

    // Same author, same day again -> byte-identical output!
    const exp1Repeat = exportNote(imp1.note, {
      format: "frontmatter",
      author: "Alice",
      exportDate: "2026-12-03",
      recordExportHistory: true,
    });
    expect(exp1Repeat.markdown).toBe(exp1.markdown);

    // Different author -> appended to authors and exportHistory
    const exp2 = exportNote(imp1.note, {
      format: "frontmatter",
      author: "Bob",
      exportDate: "2026-12-03",
      recordExportHistory: true,
    });
    const imp2 = importNote({ markdown: exp2.markdown });
    expect(imp2.note.meta.authors).toEqual(["Alice", "Bob"]);
    expect(imp2.note.meta.exportHistory).toEqual([
      { author: "Alice", date: "2026-12-03" },
      { author: "Bob", date: "2026-12-03" },
    ]);

    // Round-trip stability with exportHistory present
    const exp2Again = exportNote(imp2.note, { format: "frontmatter" });
    expect(exp2Again.markdown).toBe(exp2.markdown);
  });

  it("handles plain Markdown import with ULID generation, title inference, and sourceFile", () => {
    const plain = "# Quick Idea\n\nRemember to write tests.\n";
    const result = importNote({
      markdown: plain,
      filename: "notes/quick-idea.md",
    });

    expect(result.detectedFormat).toBe("plain");
    expect(result.warnings).toEqual([]);
    expect(isValidUlid(result.note.meta.id)).toBe(true);
    expect(result.note.meta.title).toBe("Quick Idea");
    expect(result.note.meta.sourceFile).toBe("notes/quick-idea.md");
    expect(result.note.body).toBe(plain);

    // Filename fallback when no H1 heading exists
    const noHeading = importNote({
      markdown: "Just a quick body without heading.",
      filename: "scratch-pad.txt",
    });
    expect(noHeading.note.meta.title).toBe("scratch-pad");
    expect(noHeading.note.meta.sourceFile).toBe("scratch-pad.txt");
  });

  it("recovers gracefully without throwing on malformed sidecar JSON and partial frontmatter", () => {
    const brokenSidecar = importNote({
      markdown: "# Fallback Heading\n\nBody stays intact.",
      sidecarJson: "{not valid json",
      filename: "broken.md",
    });

    expect(brokenSidecar.detectedFormat).toBe("plain");
    expect(brokenSidecar.warnings.length).toBeGreaterThan(0);
    expect(brokenSidecar.note.meta.title).toBe("Fallback Heading");
    expect(brokenSidecar.note.body).toBe("# Fallback Heading\n\nBody stays intact.");

    const partialFrontmatter = importNote({
      markdown: [
        "---",
        "title: Partial Note",
        "color: ultra-neon",
        "shape: hexagon",
        "not a valid line",
        "---",
        "Body after partial frontmatter",
      ].join("\n"),
    });

    expect(partialFrontmatter.detectedFormat).toBe("frontmatter");
    expect(partialFrontmatter.warnings.length).toBeGreaterThanOrEqual(3);
    expect(isValidUlid(partialFrontmatter.note.meta.id)).toBe(true);
    expect(partialFrontmatter.note.meta.title).toBe("Partial Note");
    expect(partialFrontmatter.note.meta.color).toBe("default");
    expect(partialFrontmatter.note.meta.shape).toBe("rounded");
    expect(partialFrontmatter.note.body).toBe("Body after partial frontmatter");

    const unclosedFrontmatter = importNote({
      markdown: "---\ntitle: Never Closed\nNo closing delimiter",
    });
    expect(unclosedFrontmatter.detectedFormat).toBe("plain");
    expect(unclosedFrontmatter.warnings.length).toBeGreaterThan(0);
    expect(unclosedFrontmatter.note.body).toContain("Never Closed");
  });

  it("produces deterministic slugs for English, Korean, and punctuation-only titles", () => {
    expect(slugifyTitle("Sample Postapad Note")).toBe("sample-postapad-note");
    expect(slugifyTitle("회의록: 2026년 12월!")).toBe("회의록-2026년-12월");
    expect(slugifyTitle("   !!!   ")).toBe("untitled");
  });
});
