// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { createUlid, isValidUlid } from "./ulid.js";

describe("ULID generator and validator", () => {
  it("generates canonical 26-character Crockford Base32 ULIDs", () => {
    const id = createUlid();
    expect(id).toHaveLength(26);
    expect(isValidUlid(id)).toBe(true);
  });

  it("produces lexicographically sortable IDs for increasing timestamps", () => {
    const t1 = Date.UTC(2026, 0, 1, 0, 0, 0);
    const t2 = Date.UTC(2026, 11, 3, 12, 0, 0);
    const id1 = createUlid(t1);
    const id2 = createUlid(t2);
    expect(id1 < id2).toBe(true);
    expect(id1.slice(0, 10) < id2.slice(0, 10)).toBe(true);
  });

  it("clamps negative and out-of-range timestamps safely", () => {
    const minId = createUlid(-100);
    expect(minId.startsWith("0000000000")).toBe(true);
    expect(isValidUlid(minId)).toBe(true);

    const maxId = createUlid(Number.MAX_SAFE_INTEGER);
    expect(maxId.startsWith("7ZZZZZZZZZ")).toBe(true);
    expect(isValidUlid(maxId)).toBe(true);
  });

  it("rejects malformed ULIDs", () => {
    expect(isValidUlid("01J00000000000000000000001")).toBe(true);
    expect(isValidUlid("")).toBe(false);
    expect(isValidUlid("01J0000000000000000000000")).toBe(false); // 25 chars
    expect(isValidUlid("81J00000000000000000000001")).toBe(false); // first char > 7
    expect(isValidUlid("01J0000000000000000000000I")).toBe(false); // 'I' forbidden
    expect(isValidUlid("01J0000000000000000000000L")).toBe(false); // 'L' forbidden
    expect(isValidUlid("01J0000000000000000000000O")).toBe(false); // 'O' forbidden
    expect(isValidUlid("01J0000000000000000000000U")).toBe(false); // 'U' forbidden
    expect(isValidUlid("01j00000000000000000000001")).toBe(false); // lowercase
  });
});
