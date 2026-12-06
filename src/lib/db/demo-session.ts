import type { User } from '@supabase/supabase-js';
import {
  DEMO_ACCOUNT_DISPLAY_NAME,
  DEMO_ACCOUNT_EMAIL,
  DEMO_ACCOUNT_PASSWORD,
  DEMO_ACCOUNT_USER_ID,
} from '$lib/demo/account';
import { isTauri } from '$lib/platform';

const FLAG_KEY = 'rap_demo_offline_auth';
export const DEMO_REAL_USER_ID_KEY = 'rap_demo_real_user_id';

/** Last real Auth id of demo@ on this device (seed may not match the fixed UUID). */
export function rememberedDemoUserId(): string | null {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem(DEMO_REAL_USER_ID_KEY);
}

/** Owner id for the offline persona: real demo@ id if known, else the fixed seed UUID. */
export function getDemoOfflineUserId(): string {
  return rememberedDemoUserId() ?? DEMO_ACCOUNT_USER_ID;
}

export function isDemoOfflineSession(): boolean {
  if (typeof localStorage === 'undefined') return false;
  return localStorage.getItem(FLAG_KEY) === '1';
}

export function clearDemoOfflineSession(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(FLAG_KEY);
}

/** Synthetic User for offline demo Auth (matches seeded online id). */
export function buildDemoOfflineUser(): User {
  const now = new Date().toISOString();
  return {
    id: getDemoOfflineUserId(),
    aud: 'authenticated',
    role: 'authenticated',
    email: DEMO_ACCOUNT_EMAIL,
    email_confirmed_at: now,
    phone: '',
    confirmed_at: now,
    last_sign_in_at: now,
    app_metadata: { provider: 'email', providers: ['email'], role: 'user' },
    user_metadata: { display_name: DEMO_ACCOUNT_DISPLAY_NAME },
    identities: [],
    created_at: now,
    updated_at: now,
    is_anonymous: false,
  } as User;
}

export function startDemoOfflineSession(): User {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(FLAG_KEY, '1');
  }
  return buildDemoOfflineUser();
}

/**
 * Tauri-only offline fallback after real Auth failed.
 * Requires exact demo email + bundled demo password.
 */
export function tryStartDemoOfflineAuth(email: string, password: string): User | null {
  if (!isTauri()) return null;
  if (email.trim().toLowerCase() !== DEMO_ACCOUNT_EMAIL) return null;
  if (password !== DEMO_ACCOUNT_PASSWORD) return null;
  return startDemoOfflineSession();
}

export {
  DEMO_ACCOUNT_EMAIL,
  DEMO_ACCOUNT_PASSWORD,
  DEMO_ACCOUNT_USER_ID,
  DEMO_ACCOUNT_DISPLAY_NAME,
};
