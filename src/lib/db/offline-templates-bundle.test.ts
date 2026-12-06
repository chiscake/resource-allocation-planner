import { afterEach, describe, expect, it } from 'vitest';
import {
  clearPublicTemplatesCache,
  ensureBundledPublicTemplatesIfEmpty,
  loadPublicTemplatesCache,
  savePublicTemplatesCache,
} from '$lib/db/offline-templates';
import { createMemoryOfflineBackend, setOfflineBackend } from '$lib/db/offline-idb';
import { BUNDLED_PUBLIC_TEMPLATES } from '$lib/demo/bundled-public-templates';

afterEach(() => {
  setOfflineBackend(null);
});

describe('ensureBundledPublicTemplatesIfEmpty', () => {
  it('seeds bundled catalog when cache empty', async () => {
    setOfflineBackend(createMemoryOfflineBackend());
    await clearPublicTemplatesCache();
    const snap = await ensureBundledPublicTemplatesIfEmpty();
    expect(snap.rows).toHaveLength(BUNDLED_PUBLIC_TEMPLATES.length);
    expect(snap.rows.some((r) => r.title === 'Задача 13')).toBe(true);
    const again = await ensureBundledPublicTemplatesIfEmpty();
    expect(again.rows).toHaveLength(snap.rows.length);
  });

  it('keeps an existing non-empty cache', async () => {
    setOfflineBackend(createMemoryOfflineBackend());
    await savePublicTemplatesCache([
      {
        id: 'existing',
        title: 'Already there',
        model: null,
        owner_id: null,
      },
    ]);
    const snap = await ensureBundledPublicTemplatesIfEmpty();
    expect(snap.rows).toHaveLength(1);
    expect(snap.rows[0]?.title).toBe('Already there');
    const loaded = await loadPublicTemplatesCache();
    expect(loaded?.rows[0]?.id).toBe('existing');
  });
});
