import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryOfflineBackend, setOfflineBackend } from '$lib/db/offline-idb';
import { getCachedTask, putCachedTask } from '$lib/db/offline-tasks';
import { loadPersonalTemplatesCache, savePersonalTemplatesCache } from '$lib/db/offline-templates';
import { loadOfflineComparisons, saveOfflineComparisons } from '$lib/db/offline-comparisons';
import { reconcileDemoIdentity } from '$lib/db/demo-identity';
import { getDemoOfflineUserId } from '$lib/db/demo-session';
import { DEMO_ACCOUNT_EMAIL, DEMO_ACCOUNT_USER_ID } from '$lib/demo/account';
import { createBlankModel } from '$lib/domain';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
}

const REAL = 'b1111111-1111-4111-8111-111111111111';

beforeEach(() => {
  setOfflineBackend(createMemoryOfflineBackend());
  vi.stubGlobal('localStorage', memoryStorage());
});

describe('reconcileDemoIdentity', () => {
  it('ignores other users', async () => {
    await reconcileDemoIdentity({ id: REAL, email: 'x@example.com' });
    expect(getDemoOfflineUserId()).toBe(DEMO_ACCOUNT_USER_ID);
  });

  it('remembers real id and rekeys tasks, templates, comparisons', async () => {
    const model = createBlankModel();
    const node = (id: string) =>
      ({ id, owner_id: DEMO_ACCOUNT_USER_ID }) as unknown as Parameters<
        typeof putCachedTask
      >[0]['root'];
    await putCachedTask({
      id: 't1',
      title: 'T',
      root: node('t1'),
      children: [node('k1')],
      dirty: true,
    });
    await savePersonalTemplatesCache(DEMO_ACCOUNT_USER_ID, [
      {
        id: 'tpl',
        title: 'A',
        model,
        updated_at: null,
        system_kind: null,
        publish_status: null,
        dirty: true,
      },
    ]);
    await saveOfflineComparisons(DEMO_ACCOUNT_USER_ID, [
      { id: 'c1', node_ids: ['a', 'b'], created_at: 'x', localOnly: true },
    ]);

    await reconcileDemoIdentity({ id: REAL, email: DEMO_ACCOUNT_EMAIL });

    expect(getDemoOfflineUserId()).toBe(REAL);
    const rec = await getCachedTask('t1');
    expect(rec?.root.owner_id).toBe(REAL);
    expect(rec?.children[0].owner_id).toBe(REAL);
    expect((await loadPersonalTemplatesCache(REAL))?.rows).toHaveLength(1);
    expect(await loadPersonalTemplatesCache(DEMO_ACCOUNT_USER_ID)).toBeNull();
    expect((await loadOfflineComparisons(REAL))?.rows[0].id).toBe('c1');

    await reconcileDemoIdentity({ id: REAL, email: DEMO_ACCOUNT_EMAIL });
    expect((await getCachedTask('t1'))?.root.owner_id).toBe(REAL);
  });

  it('rekeys from a previously remembered id after db reset', async () => {
    await reconcileDemoIdentity({ id: REAL, email: DEMO_ACCOUNT_EMAIL });
    await saveOfflineComparisons(REAL, [{ id: 'c2', node_ids: ['a'], created_at: 'x' }]);
    const next = 'c2222222-2222-4222-8222-222222222222';
    await reconcileDemoIdentity({ id: next, email: DEMO_ACCOUNT_EMAIL });
    expect((await loadOfflineComparisons(next))?.rows[0].id).toBe('c2');
  });
});
