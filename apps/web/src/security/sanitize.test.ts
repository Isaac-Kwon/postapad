// SPDX-License-Identifier: MIT
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createSafeTextElement,
  isSafeExternalUrl,
  parseHashFileUrl,
} from "./sanitize.js";

describe("isSafeExternalUrl", () => {
  it("accepts valid http and https URLs", () => {
    expect(isSafeExternalUrl("https://postapad.isaack.dev/docs")).toBe(true);
    expect(isSafeExternalUrl("http://localhost:4173/note.md")).toBe(true);
    expect(isSafeExternalUrl("  HTTPS://EXAMPLE.COM/path?x=1#top  ")).toBe(true);
  });

  it("rejects dangerous schemes and malformed URLs", () => {
    const vectors = [
      "javascript:alert(1)",
      "JAVASCRIPT:alert(document.cookie)",
      "  javascript:void(0)",
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "blob:https://example.com/123",
      "/relative/path.md",
      "",
      "   ",
      "not a url",
      "https://",
    ];

    for (const candidate of vectors) {
      expect(isSafeExternalUrl(candidate)).toBe(false);
    }
  });
});

describe("parseHashFileUrl", () => {
  it("parses valid #file= fragments and preserves host", () => {
    const target = "https://example.com:8443/notes/hello+world.md?raw=1";
    const parsed = parseHashFileUrl(`#file=${encodeURIComponent(target)}`);
    expect(parsed).toEqual({
      url: target,
      host: "example.com:8443",
    });
  });

  it("parses #file= alongside other hash parameters", () => {
    const parsed = parseHashFileUrl(
      `#view=preview&file=${encodeURIComponent("https://docs.example.org/readme.md")}`,
    );
    expect(parsed).toEqual({
      url: "https://docs.example.org/readme.md",
      host: "docs.example.org",
    });
  });

  it("rejects query parameters and unsafe schemes", () => {
    expect(parseHashFileUrl("?file=https%3A%2F%2Fexample.com%2Fnote.md")).toBeNull();
    expect(parseHashFileUrl("#file=javascript%3Aalert(1)")).toBeNull();
    expect(parseHashFileUrl("#file=data%3Atext%2Fhtml%2C%3Cscript%3E")).toBeNull();
    expect(parseHashFileUrl("#file=%E0%A4%A")).toBeNull();
    expect(parseHashFileUrl("#file=")).toBeNull();
    expect(parseHashFileUrl("")).toBeNull();
  });
});

describe("createSafeTextElement", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sets textContent without touching innerHTML", () => {
    const fakeEl = {
      tagName: "DIV",
      textContent: "",
      set innerHTML(_v: string) {
        throw new Error("innerHTML must not be used");
      },
    };
    const createElement = vi.fn(() => fakeEl);
    vi.stubGlobal("document", { createElement });

    const el = createSafeTextElement("div", "<script>alert('xss')</script>");
    expect(createElement).toHaveBeenCalledWith("div");
    expect(el.textContent).toBe("<script>alert('xss')</script>");
  });
});
