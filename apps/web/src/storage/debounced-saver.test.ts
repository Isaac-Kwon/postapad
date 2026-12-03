// SPDX-License-Identifier: MIT
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DebouncedNoteSaver, type LifecycleTarget } from "./debounced-saver.js";

describe("DebouncedNoteSaver", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("coalesces rapid edits within 500ms into a single write", async () => {
    const saved: Array<{ key: string; value: string }> = [];
    const saver = new DebouncedNoteSaver<string>((key, value) => {
      saved.push({ key, value });
    });

    saver.schedule("note-1", "v1");
    vi.advanceTimersByTime(200);
    saver.schedule("note-1", "v2");
    vi.advanceTimersByTime(200);
    saver.schedule("note-1", "v3");

    expect(saved).toEqual([]);
    expect(saver.hasPending("note-1")).toBe(true);

    await vi.advanceTimersByTimeAsync(500);
    expect(saved).toEqual([{ key: "note-1", value: "v3" }]);
    expect(saver.hasPending("note-1")).toBe(false);
  });

  it("flushes immediately on note switch and avoids duplicate writes", async () => {
    const saveFn = vi.fn(async (_key: string, _value: string) => {
      await Promise.resolve();
    });
    const saver = new DebouncedNoteSaver<string>(saveFn, 500);

    saver.schedule("note-a", "draft A");
    saver.schedule("note-b", "draft B");

    // Concurrent explicit flushes for note-a must only write once.
    await Promise.all([saver.flush("note-a"), saver.flush("note-a")]);
    expect(saveFn).toHaveBeenCalledTimes(1);
    expect(saveFn).toHaveBeenCalledWith("note-a", "draft A");

    // Advance past 500ms: note-a must not fire again; note-b fires once.
    await vi.advanceTimersByTimeAsync(500);
    expect(saveFn).toHaveBeenCalledTimes(2);
    expect(saveFn).toHaveBeenNthCalledWith(2, "note-b", "draft B");
  });

  it("flushes pending saves on visibilitychange (hidden) and pagehide, and cleans up", async () => {
    const saveFn = vi.fn();
    const saver = new DebouncedNoteSaver<string>(saveFn, 500);

    const listeners = new Map<string, Set<EventListener>>();
    const mockTarget: LifecycleTarget = {
      visibilityState: "visible",
      addEventListener(type, listener) {
        const set = listeners.get(type) ?? new Set<EventListener>();
        set.add(listener);
        listeners.set(type, set);
      },
      removeEventListener(type, listener) {
        listeners.get(type)?.delete(listener);
      },
    };

    const detach = saver.attachLifecycleGuards(mockTarget);

    saver.schedule("note-1", "visible edit");
    for (const cb of listeners.get("visibilitychange") ?? []) {
      cb({} as Event);
    }
    expect(saveFn).not.toHaveBeenCalled();

    mockTarget.visibilityState = "hidden";
    for (const cb of listeners.get("visibilitychange") ?? []) {
      cb({} as Event);
    }
    await Promise.resolve();
    expect(saveFn).toHaveBeenCalledTimes(1);
    expect(saveFn).toHaveBeenCalledWith("note-1", "visible edit");

    saver.schedule("note-2", "before unload");
    for (const cb of listeners.get("pagehide") ?? []) {
      cb({} as Event);
    }
    await Promise.resolve();
    expect(saveFn).toHaveBeenCalledTimes(2);
    expect(saveFn).toHaveBeenCalledWith("note-2", "before unload");

    detach();
    saver.schedule("note-3", "after detach");
    for (const cb of listeners.get("pagehide") ?? []) {
      cb({} as Event);
    }
    await Promise.resolve();
    expect(saveFn).toHaveBeenCalledTimes(2);
    saver.cancel();
  });
});
