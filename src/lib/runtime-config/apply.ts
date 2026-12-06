import { getOfflineBackend } from '$lib/db/offline-idb';
import { recreateSupabase, supabase } from '$lib/db/supabase';
import {
  getRuntimeConfig,
  resetRuntimeConfig,
  saveRuntimeConfig,
  type RuntimeConnectionConfig,
} from './index';
import { wipeKindForChange } from './wipe';

async function clearOfflineIdb(): Promise<void> {
  const backend = getOfflineBackend();
  await backend.clear('tasks');
  await backend.clear('meta');
}

async function applyWipe(kind: ReturnType<typeof wipeKindForChange>): Promise<void> {
  if (kind === 'none') return;
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // Best-effort: old client may already be dead.
  }
  if (kind === 'sign_out_and_clear_idb') {
    await clearOfflineIdb();
  }
}

/** Save new connection settings, wipe if needed, hot-swap client. */
export async function applySavedConnection(
  next: RuntimeConnectionConfig,
): Promise<RuntimeConnectionConfig> {
  const prev = getRuntimeConfig();
  const kind = wipeKindForChange(prev, next);
  const saved = await saveRuntimeConfig(next);
  await applyWipe(kind);
  recreateSupabase(saved);
  return saved;
}

/** Reset to baked defaults with the same wipe/hot-swap rules. */
export async function applyResetConnection(): Promise<RuntimeConnectionConfig> {
  const prev = getRuntimeConfig();
  const baked = await resetRuntimeConfig();
  const kind = wipeKindForChange(prev, baked);
  await applyWipe(kind);
  recreateSupabase(baked);
  return baked;
}
