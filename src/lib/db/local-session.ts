import type { User } from '@supabase/supabase-js';
import { buildDemoOfflineUser, isDemoOfflineSession } from '$lib/db/demo-session';
import { supabase } from '$lib/db/supabase';

/**
 * Signed-in user from the local session store (no Auth HTTP round-trip).
 * Prefer a real Supabase session; fall back to Tauri offline demo persona.
 * Use this for offline-safe UI gates; reserve `getUser()` for online writes that need server validation.
 */
export async function getLocalUser(): Promise<User | null> {
  const { data } = await supabase.auth.getSession();
  if (data.session?.user) return data.session.user;
  if (isDemoOfflineSession()) return buildDemoOfflineUser();
  return null;
}
