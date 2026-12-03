// SPDX-License-Identifier: MIT

const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;

/**
 * Validates that a raw URL string uses an allowed external scheme (`http:` or `https:`).
 * Rejects `javascript:`, `data:`, `vbscript:`, `file:`, relative paths, control chars, and malformed URLs.
 */
export function isSafeExternalUrl(raw: string): boolean {
  if (typeof raw !== "string") {
    return false;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0 || CONTROL_CHAR_RE.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    return parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

/**
 * Parses a `#file=<encodedUrl>` privacy fragment (never query params) and validates the target URL.
 * Returns `{ url, host }` when valid, or `null` otherwise.
 */
export function parseHashFileUrl(hash: string): { url: string; host: string } | null {
  if (typeof hash !== "string" || hash.length === 0 || hash.startsWith("?")) {
    return null;
  }

  const fragment = hash.startsWith("#") ? hash.slice(1) : hash;
  if (fragment.length === 0) {
    return null;
  }

  for (const part of fragment.split("&")) {
    if (!part.startsWith("file=")) {
      continue;
    }
    const encoded = part.slice("file=".length);
    if (encoded.length === 0) {
      return null;
    }
    let decoded: string;
    try {
      decoded = decodeURIComponent(encoded);
    } catch {
      return null;
    }
    if (!isSafeExternalUrl(decoded)) {
      return null;
    }
    const parsed = new URL(decoded.trim());
    return {
      url: parsed.href,
      host: parsed.host,
    };
  }

  return null;
}

/**
 * Creates a DOM element and assigns plain text via `textContent` (never `innerHTML`).
 */
export function createSafeTextElement(tag: string, text: string): HTMLElement {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}
