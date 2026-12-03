// SPDX-License-Identifier: MIT

export type SaveCallback<T> = (key: string, payload: T) => Promise<void> | void;

export interface DebouncedSaverOptions {
  delayMs?: number;
}

export interface LifecycleTarget {
  addEventListener(type: string, listener: EventListener): void;
  removeEventListener(type: string, listener: EventListener): void;
  visibilityState?: DocumentVisibilityState;
}

interface PendingEntry<T> {
  payload: T;
  timer: ReturnType<typeof setTimeout>;
}

const DEFAULT_DEBOUNCE_MS = 500;

/**
 * Coalesces rapid per-key note edits with a configurable debounce delay (500ms default),
 * guarantees sequential per-key writes with zero duplicate flushes, and flushes on lifecycle events.
 */
export class DebouncedNoteSaver<T> {
  private readonly saveFn: SaveCallback<T>;
  private readonly delayMs: number;
  private readonly pending = new Map<string, PendingEntry<T>>();
  private readonly inFlight = new Map<string, Promise<void>>();

  constructor(saveFn: SaveCallback<T>, optionsOrDelay: number | DebouncedSaverOptions = DEFAULT_DEBOUNCE_MS) {
    this.saveFn = saveFn;
    const rawDelay =
      typeof optionsOrDelay === "number"
        ? optionsOrDelay
        : (optionsOrDelay.delayMs ?? DEFAULT_DEBOUNCE_MS);
    this.delayMs = Math.max(0, rawDelay);
  }

  schedule(key: string, payload: T): void {
    const existing = this.pending.get(key);
    if (existing) {
      clearTimeout(existing.timer);
    }

    const timer = setTimeout(() => {
      void this.flush(key);
    }, this.delayMs);

    this.pending.set(key, { payload, timer });
  }

  hasPending(key?: string): boolean {
    if (key !== undefined) {
      return this.pending.has(key);
    }
    return this.pending.size > 0;
  }

  cancel(key?: string): void {
    if (key !== undefined) {
      const entry = this.pending.get(key);
      if (entry) {
        clearTimeout(entry.timer);
        this.pending.delete(key);
      }
      return;
    }

    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
    }
    this.pending.clear();
  }

  async flush(key?: string): Promise<void> {
    if (key === undefined) {
      const keys = new Set<string>([
        ...this.pending.keys(),
        ...this.inFlight.keys(),
      ]);
      await Promise.all([...keys].map((k) => this.flush(k)));
      return;
    }

    const entry = this.pending.get(key);
    if (!entry) {
      const active = this.inFlight.get(key);
      if (active) {
        await active;
      }
      return;
    }

    clearTimeout(entry.timer);
    // Remove before invoking saveFn so concurrent flushes never duplicate this payload.
    this.pending.delete(key);

    const prev = this.inFlight.get(key);
    const run = (async () => {
      if (prev) {
        await prev.catch(() => undefined);
      }
      await this.saveFn(key, entry.payload);
    })().finally(() => {
      if (this.inFlight.get(key) === run) {
        this.inFlight.delete(key);
      }
    });

    this.inFlight.set(key, run);
    await run;
  }

  attachLifecycleGuards(target?: (Window & Document) | LifecycleTarget): () => void {
    const docTarget: LifecycleTarget | undefined =
      target ?? (typeof document !== "undefined" ? (document as unknown as LifecycleTarget) : undefined);
    const winTarget: LifecycleTarget | undefined =
      target ?? (typeof window !== "undefined" ? (window as unknown as LifecycleTarget) : undefined);

    const onVisibilityChange: EventListener = () => {
      if (docTarget?.visibilityState === "hidden") {
        void this.flush();
      }
    };

    const onPageHide: EventListener = () => {
      void this.flush();
    };

    docTarget?.addEventListener("visibilitychange", onVisibilityChange);
    winTarget?.addEventListener("pagehide", onPageHide);

    return () => {
      docTarget?.removeEventListener("visibilitychange", onVisibilityChange);
      winTarget?.removeEventListener("pagehide", onPageHide);
    };
  }
}
