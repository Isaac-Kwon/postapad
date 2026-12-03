// SPDX-License-Identifier: MIT

/**
 * Zero-dependency ULID (Universally Unique Lexicographically Sortable Identifier)
 * implementation using Crockford's Base32 alphabet.
 *
 * Pure TypeScript with zero DOM, browser, or Node-specific imports.
 */

const CROCKFORD_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const MAX_TIMESTAMP_MS = 0xffffffffffff; // 2^48 - 1 (281474976710655)
const ULID_PATTERN = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/;

interface CryptoLike {
  getRandomValues?: (array: Uint8Array) => Uint8Array;
}

function getRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  const cryptoObj = (globalThis as { crypto?: CryptoLike }).crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
    cryptoObj.getRandomValues(bytes);
    return bytes;
  }

  // Fallback for environments without globalThis.crypto.getRandomValues.
  for (let i = 0; i < length; i++) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

function encodeTimestamp(nowMs: number): string {
  let remaining = Math.floor(nowMs);
  if (!Number.isFinite(remaining) || remaining < 0) {
    remaining = 0;
  } else if (remaining > MAX_TIMESTAMP_MS) {
    remaining = MAX_TIMESTAMP_MS;
  }

  const chars = new Array<string>(10);
  for (let i = 9; i >= 0; i--) {
    const mod = remaining % 32;
    chars[i] = CROCKFORD_ALPHABET.charAt(mod);
    remaining = Math.floor(remaining / 32);
  }
  return chars.join("");
}

function encodeRandom80Bits(bytes: Uint8Array): string {
  // 10 bytes = 80 bits -> 16 Crockford Base32 characters (two 40-bit / 8-char blocks).
  const chars = new Array<string>(16);
  for (let block = 0; block < 2; block++) {
    const offset = block * 5;
    const b0 = bytes[offset] ?? 0;
    const b1 = bytes[offset + 1] ?? 0;
    const b2 = bytes[offset + 2] ?? 0;
    const b3 = bytes[offset + 3] ?? 0;
    const b4 = bytes[offset + 4] ?? 0;

    const out = block * 8;
    chars[out] = CROCKFORD_ALPHABET.charAt(b0 >>> 3);
    chars[out + 1] = CROCKFORD_ALPHABET.charAt(((b0 & 0x07) << 2) | (b1 >>> 6));
    chars[out + 2] = CROCKFORD_ALPHABET.charAt((b1 >>> 1) & 0x1f);
    chars[out + 3] = CROCKFORD_ALPHABET.charAt(((b1 & 0x01) << 4) | (b2 >>> 4));
    chars[out + 4] = CROCKFORD_ALPHABET.charAt(((b2 & 0x0f) << 1) | (b3 >>> 7));
    chars[out + 5] = CROCKFORD_ALPHABET.charAt((b3 >>> 2) & 0x1f);
    chars[out + 6] = CROCKFORD_ALPHABET.charAt(((b3 & 0x03) << 3) | (b4 >>> 5));
    chars[out + 7] = CROCKFORD_ALPHABET.charAt(b4 & 0x1f);
  }
  return chars.join("");
}

/**
 * Generate a 26-character Crockford Base32 ULID sortable by UTC millisecond timestamp.
 */
export function createUlid(nowMs: number = Date.now()): string {
  const timePart = encodeTimestamp(nowMs);
  const randomPart = encodeRandom80Bits(getRandomBytes(10));
  return `${timePart}${randomPart}`;
}

/**
 * Validate whether a string is a canonical 26-character Crockford Base32 ULID.
 */
export function isValidUlid(value: string): boolean {
  return typeof value === "string" && ULID_PATTERN.test(value);
}
