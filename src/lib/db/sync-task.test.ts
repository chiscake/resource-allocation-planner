import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryOfflineBackend, setOfflineBackend } from '$lib/db/offline-idb';
import { emptyShareState, getCachedTask, putCachedTask } from '$lib/db/offline-tasks';
import { createBlankModel } from '$lib/domain';

const upserts: Array<{ rows: unknown }> = [];
let cloudRoot: { id: string; updated_at: string } | null = null;
let cloudKids: Array<{ id: string; deleted_at: string | null }> = [];

vi.mock('$lib/db/supabase', () => ({
  supabase: {
    from: () => ({
      upsert: (rows: unknown) => {
        upserts.push({ rows });
        return Promise.resolve({ error: null });
      },
      select: () => ({
        eq: (col: string) =>
          col === 'id'
            ? { maybeSingle: () => Promise.resolve({ data: cloudRoot, error: null }) }
            : Promise.resolve({ data: cloudKids, error: null }),
      }),
    }),
  },
}));

import { syncDirtyTasks } from '$lib/db/sync-task';

function record(id: string, updatedAt: string, dirty = true) {
  const node = {
    id,
    title: id,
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
    updated_at: updatedAt,
    created_at: null,
  };
  return {
    id,
    title: id,
    root: node,
    children: [
      { ...node, id: `${id}-kid`, kind: 'sensitivity', parent_id: id, what_if_generation: 1 },
    ],
    dirty,
    shareState: emptyShareState(),
  };
}

describe('syncDirtyTasks', () => {
  beforeEach(() => {
    setOfflineBackend(createMemoryOfflineBackend());
    upserts.length = 0;
    cloudRoot = null;
    cloudKids = [];
  });

  it('inserts a task that never reached the server and clears dirty', async () => {
    await putCachedTask(record('t1', '2026-01-01T00:00:00Z'));
    const res = await syncDirtyTasks('u1');
    expect(res).toEqual({ synced: 1, conflicts: 0, failed: 0 });
    expect(upserts).toHaveLength(2);
    expect((await getCachedTask('t1'))?.dirty).toBe(false);
  });

  it('leaves dirty when the cloud copy is newer', async () => {
    cloudRoot = { id: 't2', updated_at: '2026-02-01T00:00:00Z' };
    await putCachedTask(record('t2', '2026-01-01T00:00:00Z'));
    const res = await syncDirtyTasks('u1');
    expect(res).toEqual({ synced: 0, conflicts: 1, failed: 0 });
    expect(upserts).toHaveLength(0);
    expect((await getCachedTask('t2'))?.dirty).toBe(true);
  });

  it('ignores other owners and clean records', async () => {
    await putCachedTask(record('t3', '2026-01-01T00:00:00Z', false));
    const res = await syncDirtyTasks('someone-else');
    expect(res).toEqual({ synced: 0, conflicts: 0, failed: 0 });
  });
});
