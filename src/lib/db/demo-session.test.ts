import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildDemoOfflineUser,
  clearDemoOfflineSession,
  isDemoOfflineSession,
  startDemoOfflineSession,
  tryStartDemoOfflineAuth,
  DEMO_ACCOUNT_EMAIL,
  DEMO_ACCOUNT_PASSWORD,
  DEMO_ACCOUNT_USER_ID,
} from '$lib/db/demo-session';

vi.mock('$lib/platform', () => ({
  isTauri: vi.fn(() => true),
}));

import { isTauri } from '$lib/platform';

const memoryStore = new Map<string, string>();

beforeEach(() => {
  memoryStore.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memoryStore.get(k) ?? null,
    setItem: (k: string, v: string) => {
      memoryStore.set(k, v);
    },
    removeItem: (k: string) => {
      memoryStore.delete(k);
    },
  });
});

afterEach(() => {
  clearDemoOfflineSession();
  vi.mocked(isTauri).mockReturnValue(true);
  vi.unstubAllGlobals();
});

describe('demo offline session', () => {
  it('starts and clears the localStorage flag', () => {
    expect(isDemoOfflineSession()).toBe(false);
    const user = startDemoOfflineSession();
    expect(isDemoOfflineSession()).toBe(true);
    expect(user.id).toBe(DEMO_ACCOUNT_USER_ID);
    expect(user.email).toBe(DEMO_ACCOUNT_EMAIL);
    clearDemoOfflineSession();
    expect(isDemoOfflineSession()).toBe(false);
  });

  it('buildDemoOfflineUser uses fixed id and user role', () => {
    const user = buildDemoOfflineUser();
    expect(user.id).toBe(DEMO_ACCOUNT_USER_ID);
    expect(user.app_metadata.role).toBe('user');
  });

  it('tryStartDemoOfflineAuth accepts demo credentials on Tauri', () => {
    const user = tryStartDemoOfflineAuth(DEMO_ACCOUNT_EMAIL, DEMO_ACCOUNT_PASSWORD);
    expect(user?.id).toBe(DEMO_ACCOUNT_USER_ID);
    expect(isDemoOfflineSession()).toBe(true);
  });

  it('tryStartDemoOfflineAuth rejects wrong password or email', () => {
    expect(tryStartDemoOfflineAuth(DEMO_ACCOUNT_EMAIL, 'nope')).toBeNull();
    expect(tryStartDemoOfflineAuth('other@example.com', DEMO_ACCOUNT_PASSWORD)).toBeNull();
    expect(isDemoOfflineSession()).toBe(false);
  });

  it('tryStartDemoOfflineAuth is web-disabled', () => {
    vi.mocked(isTauri).mockReturnValue(false);
    expect(tryStartDemoOfflineAuth(DEMO_ACCOUNT_EMAIL, DEMO_ACCOUNT_PASSWORD)).toBeNull();
  });
});
