/**
 * Embedded demo account (Tauri offline Auth fallback + seed user).
 * Keep in sync with `scripts/seed-users.mjs` and `devQuickLogin.ts`.
 */

/** Stable Auth / offline owner id — seed createUser must use the same value. */
export const DEMO_ACCOUNT_USER_ID = 'a0000000-0000-4000-8000-0000000000de';

export const DEMO_ACCOUNT_EMAIL = 'demo@example.com';

/** Matches default SEED_PASSWORD / DEV_QUICK_PASSWORD. */
export const DEMO_ACCOUNT_PASSWORD = 'password123';

export const DEMO_ACCOUNT_DISPLAY_NAME = 'demo';
