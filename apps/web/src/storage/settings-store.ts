// SPDX-License-Identifier: MIT
import {
  normalizeSettings,
  type PostapadSettings,
  STORAGE_KEYS,
} from "@postapad/core";

function resolveStorage(storage?: Storage): Storage | null {
  if (storage) {
    return storage;
  }
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

function readRawSettingsObject(storage: Storage | null): Record<string, unknown> {
  if (!storage) {
    return {};
  }
  try {
    const raw = storage.getItem(STORAGE_KEYS.settings);
    if (!raw) {
      return {};
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

/**
 * Reads Postapad settings from localStorage (`postapad:settings`), safely normalizing
 * malformed or missing values to defaults.
 */
export function readSettings(storage?: Storage): PostapadSettings {
  const target = resolveStorage(storage);
  return normalizeSettings(readRawSettingsObject(target));
}

/**
 * Performs a strict read-modify-write update on `postapad:settings`,
 * preserving any unknown keys already stored (forward/backward compatibility).
 */
export function writeSettings(
  patch: Partial<PostapadSettings>,
  storage?: Storage,
): PostapadSettings {
  const target = resolveStorage(storage);
  const existing = readRawSettingsObject(target);

  const cleanPatch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) {
      cleanPatch[key] = value;
    }
  }

  const normalized = normalizeSettings({ ...existing, ...cleanPatch });
  const persisted: Record<string, unknown> = { ...existing, ...normalized };

  if (target) {
    target.setItem(STORAGE_KEYS.settings, JSON.stringify(persisted));
  }

  return normalized;
}

/**
 * Subscribes to cross-tab `storage` events for `postapad:settings`.
 * Returns an unsubscribe function.
 */
export function subscribeSettingsStorage(
  onChange: (settings: PostapadSettings) => void,
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleStorage = (event: StorageEvent): void => {
    if (event.key !== STORAGE_KEYS.settings && event.key !== null) {
      return;
    }
    if (event.storageArea && event.storageArea !== window.localStorage) {
      return;
    }
    if (typeof event.newValue === "string") {
      try {
        const parsed: unknown = JSON.parse(event.newValue);
        if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
          onChange(normalizeSettings(parsed));
          return;
        }
      } catch {
        onChange(normalizeSettings({}));
        return;
      }
    }
    onChange(readSettings(window.localStorage));
  };

  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener("storage", handleStorage);
  };
}
