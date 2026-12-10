// Versions and runtime configuration. Configuration errors fail closed: the Worker then answers 503 everywhere.

/** Public API version (`/v1`); a breaking change gets `/v2` (docs/cloud/API_DESIGN.md §1). */
export const API_VERSION = 1;
/** Number of the newest migration this code expects; reported by /v1/health without a D1 query. */
export const SCHEMA_VERSION = 1;

export const MAX_BODY_BYTES = 256 * 1024;
export const MAX_MUTATIONS = 100;
export const CHANGES_DEFAULT_LIMIT = 200;
export const CHANGES_MAX_LIMIT = 500;
/** A mutation stamped further than this ahead of the server clock is rejected (docs/cloud/OFFLINE_SYNC.md §4). */
export const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

export type CloudMode = 'off' | 'read-only' | 'on';

export interface Env {
  DB: D1Database;
  APP_ORIGIN: string;
  CLOUD_MODE: string;
}

export interface Config {
  appOrigin: string;
  mode: CloudMode;
}

/** An https origin with no path, query, fragment, credentials or wildcard, e.g. https://hussamaltalhi.github.io. */
export function isExactHttpsOrigin(value: string): boolean {
  if (!/^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/.test(value)) return false;
  try {
    return new URL(value).origin === value;
  } catch {
    return false;
  }
}

export function readConfig(env: Partial<Env>): Config | null {
  const mode = env.CLOUD_MODE;
  const appOrigin = env.APP_ORIGIN;
  if (mode !== 'off' && mode !== 'read-only' && mode !== 'on') return null;
  if (typeof appOrigin !== 'string' || !isExactHttpsOrigin(appOrigin)) return null;
  return { appOrigin, mode };
}
