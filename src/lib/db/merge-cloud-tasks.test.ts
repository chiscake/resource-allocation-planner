import { describe, expect, it } from 'vitest';
import { createBlankModel } from '$lib/domain';
import { mergeCloudTasksWithDirtyLocal, type TaskListItem } from '$lib/db/offline-tasks';

function cloud(id: string, title: string) {
  return {
    id,
    title,
    updated_at: '2026-01-02T00:00:00.000Z',
    is_favorite: false,
    org_id: null,
    org_visibility: null,
    model: createBlankModel(),
  };
}

function cached(partial: Partial<TaskListItem> & Pick<TaskListItem, 'id' | 'dirty'>): TaskListItem {
  return {
    title: partial.title ?? partial.id,
    updated_at: partial.updated_at ?? '2026-01-03T00:00:00.000Z',
    is_favorite: false,
    org_id: null,
    org_visibility: null,
    model: createBlankModel(),
    owner_id: 'user-1',
    ...partial,
  };
}

describe('mergeCloudTasksWithDirtyLocal', () => {
  it('keeps cloud rows and marks matching dirty cache ids', () => {
    const merged = mergeCloudTasksWithDirtyLocal(
      [cloud('a', 'Cloud A'), cloud('b', 'Cloud B')],
      [cached({ id: 'a', dirty: true, title: 'Local A' })],
    );
    expect(merged).toHaveLength(2);
    expect(merged.find((r) => r.id === 'a')?.dirty).toBe(true);
    expect(merged.find((r) => r.id === 'a')?.localOnly).toBe(false);
    expect(merged.find((r) => r.id === 'b')?.dirty).toBe(false);
  });

  it('appends dirty locals missing from cloud', () => {
    const merged = mergeCloudTasksWithDirtyLocal(
      [cloud('a', 'Cloud A')],
      [
        cached({ id: 'a', dirty: false }),
        cached({
          id: 'local-1',
          dirty: true,
          title: 'Offline only',
          updated_at: '2026-01-04T00:00:00.000Z',
        }),
      ],
    );
    expect(merged.map((r) => r.id)).toEqual(['local-1', 'a']);
    expect(merged[0]?.localOnly).toBe(true);
    expect(merged[0]?.dirty).toBe(true);
  });

  it('ignores clean cache-only rows', () => {
    const merged = mergeCloudTasksWithDirtyLocal(
      [cloud('a', 'Cloud A')],
      [cached({ id: 'stale', dirty: false, title: 'Stale cache' })],
    );
    expect(merged).toHaveLength(1);
    expect(merged[0]?.id).toBe('a');
  });
});
