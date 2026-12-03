// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import {
  APP_NAME,
  APP_SLUG,
  CACHE_NAMES,
  DEFAULT_BASE_PATH,
  docLockName,
  ELECTRON_APP_ORIGIN,
  IDB_NAMES,
  PRODUCTION_ORIGIN,
  sessionChannelName,
  STORAGE_KEYS,
} from "./constants.js";

describe("permanent identity invariants", () => {
  it("locks canonical app name, slug, origin, and base path", () => {
    expect(APP_NAME).toBe("Postapad");
    expect(APP_SLUG).toBe("postapad");
    expect(PRODUCTION_ORIGIN).toBe("https://postapad.isaack.dev");
    expect(DEFAULT_BASE_PATH).toBe("/");
    expect(ELECTRON_APP_ORIGIN).toBe("app://postapad");
  });

  it("prefixes all origin-shared storage and coordination resources with postapad", () => {
    expect(STORAGE_KEYS.settings).toBe("postapad:settings");
    expect(IDB_NAMES.docs).toBe("postapad-docs");
    expect(IDB_NAMES.app).toBe("postapad-app");
    expect(CACHE_NAMES.assets).toBe("postapad-assets");
    expect(sessionChannelName("abc")).toBe("postapad:session-abc");
    expect(docLockName("note-1")).toBe("postapad:doc-note-1");
  });
});
