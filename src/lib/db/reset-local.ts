import { getOfflineBackend } from '$lib/db/offline-idb';
import { supabase } from '$lib/db/supabase';

/** Clear IndexedDB offline stores (tasks + meta: templates, comparisons, …). */
export async function clearOfflineIdb(): Promise<void> {
  const backend = getOfflineBackend();
  await backend.clear('tasks');
  await backend.clear('meta');
}

/**
 * Full local wipe for Tauri «reset device data»:
 * sign out, clear IDB, wipe localStorage + sessionStorage.
 * Does **not** touch Tauri `appsettings.json` (server URL/key).
 * Caller should hard-navigate afterward so in-memory state dies.
 */
export async function resetAllLocalAppData(): Promise<void> {
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    /* best-effort */
  }
  try {
    await clearOfflineIdb();
  } catch {
    /* best-effort */
  }
  try {
    localStorage.clear();
  } catch {
    /* best-effort */
  }
  try {
    sessionStorage.clear();
  } catch {
    /* best-effort */
  }
}
