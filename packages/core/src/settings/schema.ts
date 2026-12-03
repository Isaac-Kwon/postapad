// SPDX-License-Identifier: MIT

/**
 * Canonical settings schema, defaults, legacy ID migration, validation/clamping,
 * and version-aware import diffing for Postapad.
 */

import { METADATA_FORMATS, type MetadataFormat } from "../note/types.js";

export type EditorMode = "markdown" | "formatted" | "wysiwyg";
export type ThemeMode = "system" | "light" | "dark";
export type AccentPreset = "blue" | "green" | "purple" | "orange" | "rose" | "gray";
export type UiStyle = "professional" | "fancy" | "minimal";
export type RetentionMode = "copy" | "session" | "handle";
export type TabBehavior = "indent" | "focus";
export type LocaleSetting = "auto" | "en" | "ko";

export interface TagPreset {
  id: string;
  label: string;
  color: string;
  shape: "chip" | "text";
}

export interface PostapadSettings {
  locale: LocaleSetting;
  theme: ThemeMode;
  accent: AccentPreset;
  highContrast: boolean;
  uiStyle: UiStyle;
  editorMode: EditorMode;
  metadataFormat: MetadataFormat;
  retentionMode: RetentionMode;
  tabBehavior: TabBehavior;
  fontScale: number;
  uiZoom: number;
  authorName: string;
  recordExportHistory: boolean;
  externalLinkPreviews: boolean;
  catCompanionEnabled: boolean;
  onboardingDismissed: boolean;
  tagPresets: TagPreset[];
}

export const FONT_SCALE_MIN = 0.85;
export const FONT_SCALE_MAX = 1.5;
export const UI_ZOOM_MIN = 0.9;
export const UI_ZOOM_MAX = 2.0;

export const EDITOR_MODES: readonly EditorMode[] = [
  "markdown",
  "formatted",
  "wysiwyg",
] as const;

export const THEME_MODES: readonly ThemeMode[] = ["system", "light", "dark"] as const;

export const ACCENT_PRESETS: readonly AccentPreset[] = [
  "blue",
  "green",
  "purple",
  "orange",
  "rose",
  "gray",
] as const;

export const UI_STYLES: readonly UiStyle[] = [
  "professional",
  "fancy",
  "minimal",
] as const;

export const RETENTION_MODES: readonly RetentionMode[] = [
  "copy",
  "session",
  "handle",
] as const;

export const TAB_BEHAVIORS: readonly TabBehavior[] = ["indent", "focus"] as const;

export const LOCALE_SETTINGS: readonly LocaleSetting[] = ["auto", "en", "ko"] as const;

export const LEGACY_SETTING_ID_MAP = {
  uiStyle: {
    classic: "professional",
    modern: "fancy",
    clean: "minimal",
  },
  editorMode: {
    plain: "markdown",
    semi: "formatted",
    rich: "wysiwyg",
  },
} as const satisfies {
  uiStyle: Record<string, UiStyle>;
  editorMode: Record<string, EditorMode>;
};

export const DEFAULT_TAG_PRESETS: readonly TagPreset[] = [
  { id: "urgent", label: "긴급", color: "#E11D48", shape: "chip" },
  { id: "important", label: "중요", color: "#D97706", shape: "chip" },
  { id: "todo", label: "할일", color: "#2563EB", shape: "chip" },
  { id: "note", label: "참고", color: "#059669", shape: "text" },
] as const;

export const DEFAULT_SETTINGS: PostapadSettings = {
  locale: "auto",
  theme: "system",
  accent: "blue",
  highContrast: false,
  uiStyle: "professional",
  editorMode: "formatted",
  metadataFormat: "frontmatter",
  retentionMode: "copy",
  tabBehavior: "indent",
  fontScale: 1,
  uiZoom: 1,
  authorName: "",
  recordExportHistory: true,
  externalLinkPreviews: false,
  catCompanionEnabled: false,
  onboardingDismissed: false,
  tagPresets: DEFAULT_TAG_PRESETS.map((preset) => ({ ...preset })),
};

const KNOWN_SETTING_KEYS: readonly (keyof PostapadSettings)[] = [
  "locale",
  "theme",
  "accent",
  "highContrast",
  "uiStyle",
  "editorMode",
  "metadataFormat",
  "retentionMode",
  "tabBehavior",
  "fontScale",
  "uiZoom",
  "authorName",
  "recordExportHistory",
  "externalLinkPreviews",
  "catCompanionEnabled",
  "onboardingDismissed",
  "tagPresets",
] as const;

const KNOWN_SETTING_KEY_SET = new Set<string>(KNOWN_SETTING_KEYS);

const EDITOR_MODE_SET = new Set<string>(EDITOR_MODES);
const THEME_MODE_SET = new Set<string>(THEME_MODES);
const ACCENT_PRESET_SET = new Set<string>(ACCENT_PRESETS);
const UI_STYLE_SET = new Set<string>(UI_STYLES);
const METADATA_FORMAT_SET = new Set<string>(METADATA_FORMATS);
const RETENTION_MODE_SET = new Set<string>(RETENTION_MODES);
const TAB_BEHAVIOR_SET = new Set<string>(TAB_BEHAVIORS);
const LOCALE_SET = new Set<string>(LOCALE_SETTINGS);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function normalizeEnum<T extends string>(
  value: unknown,
  validSet: ReadonlySet<string>,
  fallback: T,
  legacyMap?: Readonly<Record<string, T>>,
): T {
  if (typeof value !== "string") {
    return fallback;
  }
  if (validSet.has(value)) {
    return value as T;
  }
  if (legacyMap && Object.prototype.hasOwnProperty.call(legacyMap, value)) {
    const mapped = legacyMap[value];
    if (mapped && validSet.has(mapped)) {
      return mapped;
    }
  }
  return fallback;
}

function normalizeTagPresets(
  raw: unknown,
  fallback: readonly TagPreset[],
): TagPreset[] {
  if (!Array.isArray(raw)) {
    return fallback.map((preset) => ({ ...preset }));
  }

  const seenIds = new Set<string>();
  const result: TagPreset[] = [];
  for (const item of raw) {
    if (!isPlainRecord(item)) continue;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const label = typeof item.label === "string" ? item.label.trim() : "";
    const color = typeof item.color === "string" ? item.color.trim() : "";
    const shape = item.shape === "text" ? "text" : item.shape === "chip" ? "chip" : null;

    if (!id || !label || !color || !shape || seenIds.has(id)) {
      continue;
    }
    seenIds.add(id);
    result.push({ id, label, color, shape });
  }
  return result;
}

function cloneSettings(settings: PostapadSettings): PostapadSettings {
  return {
    ...settings,
    tagPresets: settings.tagPresets.map((preset) => ({ ...preset })),
  };
}

/**
 * Validate, migrate legacy IDs, clamp numeric ranges, and fall back safely
 * for any missing or corrupt settings input.
 */
export function normalizeSettings(raw: unknown): PostapadSettings {
  if (!isPlainRecord(raw)) {
    return cloneSettings(DEFAULT_SETTINGS);
  }

  return {
    locale: normalizeEnum(raw.locale, LOCALE_SET, DEFAULT_SETTINGS.locale),
    theme: normalizeEnum(raw.theme, THEME_MODE_SET, DEFAULT_SETTINGS.theme),
    accent: normalizeEnum(raw.accent, ACCENT_PRESET_SET, DEFAULT_SETTINGS.accent),
    highContrast: normalizeBoolean(raw.highContrast, DEFAULT_SETTINGS.highContrast),
    uiStyle: normalizeEnum(
      raw.uiStyle,
      UI_STYLE_SET,
      DEFAULT_SETTINGS.uiStyle,
      LEGACY_SETTING_ID_MAP.uiStyle,
    ),
    editorMode: normalizeEnum(
      raw.editorMode,
      EDITOR_MODE_SET,
      DEFAULT_SETTINGS.editorMode,
      LEGACY_SETTING_ID_MAP.editorMode,
    ),
    metadataFormat: normalizeEnum(
      raw.metadataFormat,
      METADATA_FORMAT_SET,
      DEFAULT_SETTINGS.metadataFormat,
    ),
    retentionMode: normalizeEnum(
      raw.retentionMode,
      RETENTION_MODE_SET,
      DEFAULT_SETTINGS.retentionMode,
    ),
    tabBehavior: normalizeEnum(
      raw.tabBehavior,
      TAB_BEHAVIOR_SET,
      DEFAULT_SETTINGS.tabBehavior,
    ),
    fontScale: clampNumber(
      raw.fontScale,
      FONT_SCALE_MIN,
      FONT_SCALE_MAX,
      DEFAULT_SETTINGS.fontScale,
    ),
    uiZoom: clampNumber(
      raw.uiZoom,
      UI_ZOOM_MIN,
      UI_ZOOM_MAX,
      DEFAULT_SETTINGS.uiZoom,
    ),
    authorName:
      typeof raw.authorName === "string"
        ? raw.authorName.trim().slice(0, 120)
        : DEFAULT_SETTINGS.authorName,
    recordExportHistory: normalizeBoolean(
      raw.recordExportHistory,
      DEFAULT_SETTINGS.recordExportHistory,
    ),
    externalLinkPreviews: normalizeBoolean(
      raw.externalLinkPreviews,
      DEFAULT_SETTINGS.externalLinkPreviews,
    ),
    catCompanionEnabled: normalizeBoolean(
      raw.catCompanionEnabled,
      DEFAULT_SETTINGS.catCompanionEnabled,
    ),
    onboardingDismissed: normalizeBoolean(
      raw.onboardingDismissed,
      DEFAULT_SETTINGS.onboardingDismissed,
    ),
    tagPresets: normalizeTagPresets(raw.tagPresets, DEFAULT_SETTINGS.tagPresets),
  };
}

export interface SettingsImportDiff {
  incomingVersion: string | null;
  updatedKeys: string[];
  ignoredUnknownKeys: string[];
  preservedMissingKeys: string[];
  merged: PostapadSettings;
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
}

/**
 * Compute a safe merge preview when importing settings JSON:
 * - Ignores unknown keys (reported in `ignoredUnknownKeys`).
 * - Preserves current values for omitted keys (reported in `preservedMissingKeys`).
 * - Normalizes, migrates, and clamps incoming known keys.
 */
export function diffSettingsForImport(
  current: PostapadSettings,
  incomingRaw: Record<string, unknown>,
  incomingVersion?: string,
): SettingsImportDiff {
  const normalizedCurrent = normalizeSettings(current);

  const resolvedVersion =
    typeof incomingVersion === "string" && incomingVersion.trim().length > 0
      ? incomingVersion.trim()
      : typeof incomingRaw.version === "string" && incomingRaw.version.trim().length > 0
        ? incomingRaw.version.trim()
        : null;

  const ignoredUnknownKeys: string[] = [];
  for (const key of Object.keys(incomingRaw)) {
    if (!KNOWN_SETTING_KEY_SET.has(key)) {
      ignoredUnknownKeys.push(key);
    }
  }

  const preservedMissingKeys: string[] = [];
  const mergedCandidate: Record<string, unknown> = { ...normalizedCurrent };

  for (const key of KNOWN_SETTING_KEYS) {
    if (
      Object.prototype.hasOwnProperty.call(incomingRaw, key) &&
      incomingRaw[key] !== undefined
    ) {
      mergedCandidate[key] = incomingRaw[key];
    } else {
      preservedMissingKeys.push(key);
    }
  }

  const merged = normalizeSettings(mergedCandidate);
  const updatedKeys: string[] = [];

  for (const key of KNOWN_SETTING_KEYS) {
    if (
      Object.prototype.hasOwnProperty.call(incomingRaw, key) &&
      incomingRaw[key] !== undefined &&
      !valuesEqual(normalizedCurrent[key], merged[key])
    ) {
      updatedKeys.push(key);
    }
  }

  return {
    incomingVersion: resolvedVersion,
    updatedKeys,
    ignoredUnknownKeys,
    preservedMissingKeys,
    merged,
  };
}
