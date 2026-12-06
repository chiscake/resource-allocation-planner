import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createMemoryOfflineBackend,
  getOfflineBackend,
  setOfflineBackend,
} from '$lib/db/offline-idb';
import { emptyShareState, putCachedTask } from '$lib/db/offline-tasks';
import { createBlankModel } from '$lib/domain';

vi.mock('$lib/db/supabase', () => ({
  supabase: {
    auth: {
      signOut: vi.fn(async () => ({ error: null })),
    },
  },
}));

import { supabase } from '$lib/db/supabase';
import { resetAllLocalAppData } from '$lib/db/reset-local';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

beforeEach(() => {
  setOfflineBackend(createMemoryOfflineBackend());
  vi.stubGlobal('localStorage', memoryStorage());
  vi.stubGlobal('sessionStorage', memoryStorage());
  localStorage.setItem('rap_onboarding_done', '1');
  sessionStorage.setItem('rap_task_draft', '{}');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('resetAllLocalAppData', () => {
  it('clears IDB, web storage, and signs out locally', async () => {
    await putCachedTask({
      id: 't1',
      title: 'T',
      root: {
        id: 't1',
        title: 'T',
        kind: 'root',
        model: createBlankModel(),
        result: null,
        parent_id: null,
        what_if_generation: null,
        active_what_if_generation: null,
        deleted_at: null,
        mutation: null,
        org_id: null,
        org_visibility: null,
        is_favorite: false,
        owner_id: 'u1',
      },
      children: [],
      dirty: false,
      shareState: emptyShareState(),
    });
    await resetAllLocalAppData();
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(await getOfflineBackend().getAll('tasks')).toEqual([]);
  });
});
