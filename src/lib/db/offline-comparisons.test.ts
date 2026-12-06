import { afterEach, describe, expect, it } from 'vitest';
import {
  deleteOfflineComparison,
  loadOfflineComparisons,
  persistOfflineComparison,
} from '$lib/db/offline-comparisons';
import { createMemoryOfflineBackend, setOfflineBackend } from '$lib/db/offline-idb';

const USER = 'user-1';

afterEach(() => {
  setOfflineBackend(null);
});

describe('offline comparisons store', () => {
  it('persists and dedupes by ordered ids', async () => {
    setOfflineBackend(createMemoryOfflineBackend());
    await persistOfflineComparison(USER, ['a', 'b']);
    await persistOfflineComparison(USER, ['a', 'b']);
    const snap = await loadOfflineComparisons(USER);
    expect(snap?.rows).toHaveLength(1);
    expect(snap?.rows[0]?.node_ids).toEqual(['a', 'b']);

    await persistOfflineComparison(USER, ['b', 'a']);
    const snap2 = await loadOfflineComparisons(USER);
    expect(snap2?.rows).toHaveLength(2);
  });

  it('deletes a saved comparison', async () => {
    setOfflineBackend(createMemoryOfflineBackend());
    await persistOfflineComparison(USER, ['x', 'y']);
    const snap = await loadOfflineComparisons(USER);
    const id = snap?.rows[0]?.id;
    expect(id).toBeTruthy();
    await deleteOfflineComparison(USER, id!);
    const after = await loadOfflineComparisons(USER);
    expect(after?.rows ?? []).toHaveLength(0);
  });
});
