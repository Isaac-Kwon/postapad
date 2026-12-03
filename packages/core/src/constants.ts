// SPDX-License-Identifier: MIT

/**
 * Permanent identity and origin-safe namespace constants for Postapad.
 *
 * INVARIANT: Never change APP_SLUG, STORAGE_PREFIX, IDB names, or ELECTRON_APP_ORIGIN
 * after first release — changing them orphans existing user data.
 */
export const APP_NAME = "Postapad" as const;
export const APP_SLUG = "postapad" as const;
export const PRODUCTION_ORIGIN = "https://postapad.isaack.dev" as const;
export const DEFAULT_BASE_PATH = "/" as const;
export const ELECTRON_APP_ORIGIN = `app://${APP_SLUG}` as const;

export const STORAGE_KEYS = {
  settings: `${APP_SLUG}:settings`,
  debugLogConfig: `${APP_SLUG}:debug-log-config`,
} as const;

export const IDB_NAMES = {
  docs: `${APP_SLUG}-docs`,
  app: `${APP_SLUG}-app`,
} as const;

export const CACHE_NAMES = {
  assets: `${APP_SLUG}-assets`,
} as const;

export function sessionChannelName(sessionId: string): string {
  return `${APP_SLUG}:session-${sessionId}`;
}

export function docLockName(docIdOrHash: string): string {
  return `${APP_SLUG}:doc-${docIdOrHash}`;
}
