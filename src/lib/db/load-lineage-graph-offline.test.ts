import { afterEach, describe, expect, it } from 'vitest';
import { createBlankModel } from '$lib/domain';
import { createMemoryOfflineBackend, setOfflineBackend } from '$lib/db/offline-idb';
import { emptyShareState, putCachedTask } from '$lib/db/offline-tasks';
import { loadLineageGraphFromCache } from '$lib/db/load-lineage-graph';
import { KIND_SENSITIVITY } from '$lib/domain';

const USER = 'owner-1';

afterEach(() => {
  setOfflineBackend(null);
});

describe('loadLineageGraphFromCache', () => {
  it('builds roots and sensitivity children for the owner', async () => {
    setOfflineBackend(createMemoryOfflineBackend());
    const model = createBlankModel();
    await putCachedTask({
      id: 'root-1',
      title: 'Task A',
      dirty: false,
      shareState: emptyShareState(),
      root: {
        id: 'root-1',
        title: 'Task A',
        kind: 'root',
        model,
        result: null,
        parent_id: null,
        what_if_generation: null,
        active_what_if_generation: null,
        deleted_at: null,
        mutation: null,
        org_id: null,
        org_visibility: null,
        is_favorite: false,
        owner_id: USER,
      },
      children: [
        {
          id: 'child-1',
          title: 'Sens',
          kind: KIND_SENSITIVITY,
          model,
          result: null,
          parent_id: 'root-1',
          what_if_generation: 1,
          active_what_if_generation: null,
          deleted_at: null,
          mutation: { kind: 'resource_change', target: 'Ресурс 1', delta: 0.1 },
          org_id: null,
          org_visibility: null,
          is_favorite: false,
          owner_id: USER,
        },
      ],
    });
    await putCachedTask({
      id: 'other',
      title: 'Other user',
      dirty: false,
      shareState: emptyShareState(),
      root: {
        id: 'other',
        title: 'Other user',
        kind: 'root',
        model,
        result: null,
        parent_id: null,
        what_if_generation: null,
        active_what_if_generation: null,
        deleted_at: null,
        mutation: null,
        org_id: null,
        org_visibility: null,
        is_favorite: false,
        owner_id: 'someone-else',
      },
      children: [],
    });

    const graph = await loadLineageGraphFromCache(USER);
    expect(graph.nodes.some((n) => n.id === 'root-1')).toBe(true);
    expect(graph.nodes.some((n) => n.id === 'child-1')).toBe(true);
    expect(graph.nodes.some((n) => n.id === 'other')).toBe(false);
  });
});
