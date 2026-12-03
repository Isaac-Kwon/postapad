// SPDX-License-Identifier: MIT
import { signal } from "@preact/signals";
import en from "./locales/en.json";

export type Locale = "en" | "ko";
export const SUPPORTED_LOCALES: readonly Locale[] = ["en", "ko"] as const;

type Dictionary = Record<string, string>;

const dictionaries: Partial<Record<Locale, Dictionary>> = {
  en,
};

export const currentLocale = signal<Locale>("en");
const loadedVersion = signal(0);

export function detectLocale(languages?: readonly string[]): Locale {
  const candidates =
    languages ?? (typeof navigator !== "undefined" ? navigator.languages : []);
  for (const raw of candidates) {
    const base = raw.toLowerCase().split("-")[0];
    if (base === "ko") return "ko";
    if (base === "en") return "en";
  }
  return "en";
}

export async function setLocale(locale: Locale): Promise<void> {
  if (!dictionaries[locale]) {
    if (locale === "ko") {
      const mod = await import("./locales/ko.json");
      dictionaries.ko = mod.default;
    }
  }
  currentLocale.value = locale;
  loadedVersion.value += 1;
}

/**
 * Translate a UI string key with an English fallback.
 * All user-facing UI strings must call t("domain.key", "English fallback").
 * NEVER call t() inside exported user file formatters.
 */
export function t(key: string, fallback: string): string {
  // Subscribe to locale and async dictionary load updates.
  void loadedVersion.value;
  const locale = currentLocale.value;
  return dictionaries[locale]?.[key] ?? dictionaries.en?.[key] ?? fallback;
}
