// SPDX-License-Identifier: MIT
import { DEFAULT_BASE_PATH, ELECTRON_APP_ORIGIN } from "@postapad/core";

interface LaunchQueueParams {
  files?: readonly unknown[];
}

interface LaunchQueueApi {
  setConsumer(consumer: (launchParams: LaunchQueueParams) => void): void;
}

function normalizeBasePath(basePath: string): string {
  const trimmed = basePath.trim() || DEFAULT_BASE_PATH;
  return trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
}

export function isElectronShell(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  return (
    window.location.protocol === "app:" ||
    window.location.origin === ELECTRON_APP_ORIGIN
  );
}

export async function registerPostapadSw(
  basePath: string = DEFAULT_BASE_PATH,
): Promise<ServiceWorkerRegistration | null> {
  if (isElectronShell()) {
    return null;
  }
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }

  const scope = normalizeBasePath(basePath);
  const swUrl = `${scope}sw.js`;
  try {
    return await navigator.serviceWorker.register(swUrl, { scope });
  } catch {
    return null;
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export function watchOnlineStatus(cb: (online: boolean) => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleOnline = (): void => cb(true);
  const handleOffline = (): void => cb(false);

  window.addEventListener("online", handleOnline);
  window.addEventListener("offline", handleOffline);

  return () => {
    window.removeEventListener("online", handleOnline);
    window.removeEventListener("offline", handleOffline);
  };
}

export function consumeLaunchQueue(onFiles: (handles: unknown[]) => void): void {
  if (typeof window === "undefined") {
    return;
  }
  const launchQueue = (window as unknown as { launchQueue?: LaunchQueueApi })
    .launchQueue;
  if (!launchQueue || typeof launchQueue.setConsumer !== "function") {
    return;
  }

  launchQueue.setConsumer((params) => {
    if (Array.isArray(params?.files) && params.files.length > 0) {
      onFiles([...params.files]);
    }
  });
}
