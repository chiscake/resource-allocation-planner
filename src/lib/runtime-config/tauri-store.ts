import { invoke } from '@tauri-apps/api/core';
import { isTauri } from '$lib/platform';
import type { RuntimeConnectionConfig } from './types';
import { parseAppsettingsJson, serializeAppsettings } from './validate';

/**
 * Tauri app-config `appsettings.json` via custom commands
 * (`read_runtime_appsettings` / `write_runtime_appsettings`).
 * Prefer commands over plugin-fs so the crate builds on rustc 1.83.
 */
export async function readAppsettingsFile(): Promise<RuntimeConnectionConfig | null> {
  if (!isTauri()) return null;
  try {
    const raw = await invoke<string | null>('read_runtime_appsettings');
    if (raw == null || raw.trim() === '') return null;
    return parseAppsettingsJson(raw);
  } catch {
    return null;
  }
}

export async function writeAppsettingsFile(cfg: RuntimeConnectionConfig): Promise<void> {
  if (!isTauri()) return;
  await invoke('write_runtime_appsettings', { contents: serializeAppsettings(cfg) });
}
