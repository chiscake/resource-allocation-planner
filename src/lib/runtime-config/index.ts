import { env } from '$env/dynamic/public';
import { isTauri } from '$lib/platform';
import type { RuntimeConnectionConfig } from './types';
import { readAppsettingsFile, writeAppsettingsFile } from './tauri-store';
import {
  defaultConnectionConfig,
  mergeConfig,
  normalizeUrl,
  validateConnectionConfig,
} from './validate';

export type { RuntimeConnectionConfig, ConfigValidationError, WipeKind } from './types';
export {
  assertPublishableKey,
  defaultConnectionConfig,
  mergeConfig,
  normalizeUrl,
  parseAppsettingsJson,
  serializeAppsettings,
  validateConnectionConfig,
  validateUrl,
} from './validate';
export { configsEqual, wipeKindForChange } from './wipe';

let current: RuntimeConnectionConfig | null = null;
let loaded = false;
const listeners = new Set<(cfg: RuntimeConnectionConfig) => void>();

export function getBakedDefaults(): RuntimeConnectionConfig {
  return {
    supabaseUrl:
      normalizeUrl(env.PUBLIC_SUPABASE_URL ?? '') || defaultConnectionConfig().supabaseUrl,
    publishableKey: (env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim(),
  };
}

function ensureCurrent(): RuntimeConnectionConfig {
  if (!current) {
    // Prefer Vite PUBLIC_* immediately so module-level supabase init is not empty.
    current = getBakedDefaults();
  }
  return current;
}

export function getRuntimeConfig(): RuntimeConnectionConfig {
  return { ...ensureCurrent() };
}

export function isRuntimeConfigLoaded(): boolean {
  return loaded;
}

export function subscribeRuntimeConfig(fn: (cfg: RuntimeConnectionConfig) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  const snap = getRuntimeConfig();
  for (const fn of listeners) fn(snap);
}

function setCurrent(cfg: RuntimeConnectionConfig) {
  current = {
    supabaseUrl: normalizeUrl(cfg.supabaseUrl),
    publishableKey: cfg.publishableKey.trim(),
  };
  emit();
}

/** Load baked (+ Tauri file overlay). Idempotent. */
export async function loadRuntimeConfig(): Promise<RuntimeConnectionConfig> {
  const baked = getBakedDefaults();
  if (!isTauri()) {
    setCurrent(baked);
    loaded = true;
    return getRuntimeConfig();
  }
  const file = await readAppsettingsFile();
  setCurrent(mergeConfig(baked, file));
  loaded = true;
  return getRuntimeConfig();
}

/**
 * Persist override (Tauri only) and update in-memory config.
 * Web: updates memory only (no file); callers should not expose Save on web.
 */
export async function saveRuntimeConfig(
  cfg: RuntimeConnectionConfig,
): Promise<RuntimeConnectionConfig> {
  const err = validateConnectionConfig(cfg);
  if (err) throw new Error(err);
  const next: RuntimeConnectionConfig = {
    supabaseUrl: normalizeUrl(cfg.supabaseUrl),
    publishableKey: cfg.publishableKey.trim(),
  };
  if (isTauri()) {
    await writeAppsettingsFile(next);
  }
  setCurrent(next);
  loaded = true;
  return getRuntimeConfig();
}

/** Restore baked defaults; on Tauri rewrite appsettings.json to baked values. */
export async function resetRuntimeConfig(): Promise<RuntimeConnectionConfig> {
  const baked = getBakedDefaults();
  if (isTauri()) {
    await writeAppsettingsFile(baked);
  }
  setCurrent(baked);
  loaded = true;
  return getRuntimeConfig();
}
