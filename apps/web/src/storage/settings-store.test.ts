// SPDX-License-Identifier: MIT
import { DEFAULT_SETTINGS, STORAGE_KEYS } from "@postapad/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  readSettings,
  subscribeSettingsStorage,
  writeSettings,
} from "./settings-store.js";

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe("settings-store", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns defaults when storage is empty or corrupted", () => {
    expect(readSettings(createMemoryStorage())).toEqual(DEFAULT_SETTINGS);
    expect(
      readSettings(createMemoryStorage({ [STORAGE_KEYS.settings]: "{bad-json" })),
    ).toEqual(DEFAULT_SETTINGS);
    expect(
      readSettings(createMemoryStorage({ [STORAGE_KEYS.settings]: "[]" })),
    ).toEqual(DEFAULT_SETTINGS);
  });

  it("preserves unknown keys via strict read-modify-write", () => {
    const storage = createMemoryStorage({
      [STORAGE_KEYS.settings]: JSON.stringify({
        unknownFutureFlag: true,
        pluginConfig: { custom: "keep-me" },
        theme: "dark",
      }),
    });

    const updated = writeSettings({ metadataFormat: "sidecar" }, storage);
    expect(updated.theme).toBe("dark");
    expect(updated.metadataFormat).toBe("sidecar");

    const rawAfter = JSON.parse(storage.getItem(STORAGE_KEYS.settings) ?? "{}");
    expect(rawAfter.unknownFutureFlag).toBe(true);
    expect(rawAfter.pluginConfig).toEqual({ custom: "keep-me" });
    expect(rawAfter.theme).toBe("dark");
    expect(rawAfter.metadataFormat).toBe("sidecar");
  });

  it("subscribes to cross-tab storage events only for postapad:settings", () => {
    const listeners = new Set<(event: StorageEvent) => void>();
    const localStorageMock = createMemoryStorage();
    vi.stubGlobal("window", {
      localStorage: localStorageMock,
      addEventListener(type: string, cb: (event: StorageEvent) => void) {
        if (type === "storage") listeners.add(cb);
      },
      removeEventListener(type: string, cb: (event: StorageEvent) => void) {
        if (type === "storage") listeners.delete(cb);
      },
    });

    const received: unknown[] = [];
    const unsubscribe = subscribeSettingsStorage((settings) => {
      received.push(settings);
    });

    for (const cb of listeners) {
      cb({
        key: "other:key",
        newValue: JSON.stringify({ theme: "light" }),
        storageArea: localStorageMock,
      } as StorageEvent);
      cb({
        key: STORAGE_KEYS.settings,
        newValue: JSON.stringify({ theme: "dark", metadataFormat: "sidecar" }),
        storageArea: localStorageMock,
      } as StorageEvent);
    }

    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      theme: "dark",
      metadataFormat: "sidecar",
    });

    unsubscribe();
    expect(listeners.size).toBe(0);
  });
});
