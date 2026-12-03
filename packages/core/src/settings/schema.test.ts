// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  diffSettingsForImport,
  FONT_SCALE_MAX,
  FONT_SCALE_MIN,
  LEGACY_SETTING_ID_MAP,
  normalizeSettings,
  UI_ZOOM_MAX,
  UI_ZOOM_MIN,
} from "./schema.js";

describe("settings schema normalization & import diff", () => {
  it("returns default settings for null, primitives, arrays, and empty objects", () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings("corrupt")).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings(42)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings([])).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({})).toEqual(DEFAULT_SETTINGS);

    // Ensure returned tagPresets are cloned, not shared references
    const normalized = normalizeSettings({});
    normalized.tagPresets.push({
      id: "custom",
      label: "Custom",
      color: "#000000",
      shape: "chip",
    });
    expect(DEFAULT_SETTINGS.tagPresets.some((p) => p.id === "custom")).toBe(false);
  });

  it("migrates legacy style and editor mode IDs cleanly", () => {
    expect(LEGACY_SETTING_ID_MAP.uiStyle.classic).toBe("professional");
    expect(LEGACY_SETTING_ID_MAP.uiStyle.modern).toBe("fancy");
    expect(LEGACY_SETTING_ID_MAP.uiStyle.clean).toBe("minimal");

    expect(
      normalizeSettings({ uiStyle: "classic", editorMode: "plain" }),
    ).toMatchObject({
      uiStyle: "professional",
      editorMode: "markdown",
    });

    expect(
      normalizeSettings({ uiStyle: "modern", editorMode: "semi" }),
    ).toMatchObject({
      uiStyle: "fancy",
      editorMode: "formatted",
    });

    expect(
      normalizeSettings({ uiStyle: "clean", editorMode: "rich" }),
    ).toMatchObject({
      uiStyle: "minimal",
      editorMode: "wysiwyg",
    });
  });

  it("clamps fontScale (0.85..1.5) and uiZoom (0.9..2.0) and handles non-finite inputs", () => {
    const low = normalizeSettings({ fontScale: 0.2, uiZoom: 0.1 });
    expect(low.fontScale).toBe(FONT_SCALE_MIN);
    expect(low.uiZoom).toBe(UI_ZOOM_MIN);

    const high = normalizeSettings({ fontScale: 5.0, uiZoom: 9.9 });
    expect(high.fontScale).toBe(FONT_SCALE_MAX);
    expect(high.uiZoom).toBe(UI_ZOOM_MAX);

    const invalidNumbers = normalizeSettings({
      fontScale: Number.NaN,
      uiZoom: Number.POSITIVE_INFINITY,
    });
    expect(invalidNumbers.fontScale).toBe(DEFAULT_SETTINGS.fontScale);
    expect(invalidNumbers.uiZoom).toBe(DEFAULT_SETTINGS.uiZoom);
  });

  it("falls back safely on corrupt field values and filters invalid tagPresets", () => {
    const normalized = normalizeSettings({
      locale: "fr",
      theme: "midnight",
      accent: "neon",
      highContrast: "yes",
      metadataFormat: "xml",
      retentionMode: "forever",
      tabBehavior: "escape",
      authorName: 12345,
      recordExportHistory: null,
      externalLinkPreviews: "true",
      catCompanionEnabled: 1,
      tagPresets: [
        { id: "ok", label: "OK", color: "#123456", shape: "chip" },
        { id: "ok", label: "Duplicate", color: "#000000", shape: "chip" },
        { id: "", label: "Missing ID", color: "#123456", shape: "text" },
        { id: "bad-shape", label: "Bad", color: "#123456", shape: "pill" },
        "not-an-object",
      ],
    });

    expect(normalized.locale).toBe(DEFAULT_SETTINGS.locale);
    expect(normalized.theme).toBe(DEFAULT_SETTINGS.theme);
    expect(normalized.accent).toBe(DEFAULT_SETTINGS.accent);
    expect(normalized.highContrast).toBe(false);
    expect(normalized.metadataFormat).toBe("frontmatter");
    expect(normalized.retentionMode).toBe("copy");
    expect(normalized.tabBehavior).toBe("indent");
    expect(normalized.authorName).toBe("");
    expect(normalized.recordExportHistory).toBe(true);
    expect(normalized.externalLinkPreviews).toBe(false);
    expect(normalized.catCompanionEnabled).toBe(false);
    expect(normalized.tagPresets).toEqual([
      { id: "ok", label: "OK", color: "#123456", shape: "chip" },
    ]);
  });

  it("computes import diff ignoring unknown keys and preserving missing keys", () => {
    const current = normalizeSettings({
      theme: "dark",
      accent: "purple",
      fontScale: 1.25,
      authorName: "Alice",
      catCompanionEnabled: true,
    });

    const incomingRaw: Record<string, unknown> = {
      theme: "light",
      uiStyle: "modern", // legacy -> fancy
      fontScale: 3.0, // clamped -> 1.5
      accent: "purple", // unchanged
      futureExperimentalFlag: true,
      secretApiKey: "must-be-ignored",
    };

    const diff = diffSettingsForImport(current, incomingRaw, "0.2.0");

    expect(diff.incomingVersion).toBe("0.2.0");
    expect(diff.updatedKeys).toEqual(["theme", "uiStyle", "fontScale"]);
    expect(diff.ignoredUnknownKeys).toEqual([
      "futureExperimentalFlag",
      "secretApiKey",
    ]);
    expect(diff.preservedMissingKeys).toContain("authorName");
    expect(diff.preservedMissingKeys).toContain("catCompanionEnabled");
    expect(diff.preservedMissingKeys).not.toContain("theme");
    expect(diff.preservedMissingKeys).not.toContain("accent");

    expect(diff.merged.theme).toBe("light");
    expect(diff.merged.uiStyle).toBe("fancy");
    expect(diff.merged.fontScale).toBe(1.5);
    expect(diff.merged.accent).toBe("purple");
    expect(diff.merged.authorName).toBe("Alice");
    expect(diff.merged.catCompanionEnabled).toBe(true);
    expect("secretApiKey" in diff.merged).toBe(false);
  });
});
