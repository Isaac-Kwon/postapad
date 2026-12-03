// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import { detectLocale, setLocale, t } from "./index.js";
import en from "./locales/en.json";
import ko from "./locales/ko.json";

describe("i18n", () => {
  it("detects supported browser locales and falls back to en", () => {
    expect(detectLocale(["ko-KR", "en-US"])).toBe("ko");
    expect(detectLocale(["en-GB"])).toBe("en");
    expect(detectLocale(["fr-FR", "de-DE"])).toBe("en");
    expect(detectLocale([])).toBe("en");
  });

  it("keeps en and ko translation keys in exact parity", () => {
    expect(Object.keys(ko).sort()).toEqual(Object.keys(en).sort());
  });

  it("switches locales and falls back when key is missing", async () => {
    await setLocale("ko");
    expect(t("app.privacyNotice", "fallback")).toBe(
      "데이터는 이 기기 밖으로 나가지 않습니다.",
    );
    expect(t("nonexistent.key", "English fallback")).toBe("English fallback");
    await setLocale("en");
    expect(t("app.name", "fallback")).toBe("Postapad");
  });
});
