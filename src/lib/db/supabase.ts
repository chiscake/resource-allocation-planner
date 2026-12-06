import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  getRuntimeConfig,
  loadRuntimeConfig,
  type RuntimeConnectionConfig,
} from '$lib/runtime-config';

/**
 * `@supabase/supabase-js` throws if key is `''`. Empty publishable key is allowed
 * in our UI (guest/offline), so substitute a non-secret placeholder until a real key is set.
 */
const EMPTY_KEY_PLACEHOLDER = 'rap-missing-publishable-key';

function createFromConfig(cfg: RuntimeConnectionConfig): SupabaseClient {
  const key = cfg.publishableKey.trim() || EMPTY_KEY_PLACEHOLDER;
  return createClient(cfg.supabaseUrl, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

/** Live-binding client — reassigned on config hot-swap. */
export let supabase: SupabaseClient = createFromConfig(getRuntimeConfig());

let initPromise: Promise<SupabaseClient> | null = null;

/** Ensure runtime config is loaded and the client matches it. */
export async function ensureSupabaseReady(): Promise<SupabaseClient> {
  if (!initPromise) {
    initPromise = (async () => {
      const cfg = await loadRuntimeConfig();
      supabase = createFromConfig(cfg);
      return supabase;
    })();
  }
  return initPromise;
}

/** Replace the singleton after a successful Save/Reset. */
export function recreateSupabase(cfg: RuntimeConnectionConfig): SupabaseClient {
  supabase = createFromConfig(cfg);
  initPromise = Promise.resolve(supabase);
  return supabase;
}
