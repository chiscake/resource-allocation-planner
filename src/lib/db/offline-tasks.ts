import { getOfflineBackend } from '$lib/db/offline-idb';
import type { Model, Mutation, SolveResult, SolverMeta } from '$lib/domain';

export const OFFLINE_TASK_LRU_MAX = 20;

/** Serializable solve_nodes row subset for offline cache. */
export type CachedSolveNode = {
  id: string;
  title: string;
  kind: string;
  model: Model;
  result: SolveResult | null;
  parent_id: string | null;
  what_if_generation: number | null;
  active_what_if_generation: number | null;
  deleted_at: string | null;
  mutation: Mutation | null;
  org_id: string | null;
  org_visibility: 'private' | 'org' | null;
  is_favorite: boolean;
  owner_id: string;
  solver_meta?: SolverMeta | null;
  updated_at?: string | null;
  created_at?: string | null;
};

/** Grant row subset cached for owner share UI offline. */
export type CachedShareGrant = {
  id: string;
  grantee_id: string;
  label: string;
};

/**
 * Share / soft-lock snapshot from the last online refresh.
 * Missing on a record means legacy IDB → fail closed to read-only offline.
 */
export type CachedShareState = {
  hasActiveShare: boolean;
  shareUrl: string;
  shareGrants: CachedShareGrant[];
};

export type CachedTaskRecord = {
  id: string;
  title: string;
  root: CachedSolveNode;
  children: CachedSolveNode[];
  dirty: boolean;
  cachedAt: string;
  lastAccessAt: string;
  /** Present when share/lock was known at cache write. Absent = legacy → fail closed. */
  shareState?: CachedShareState;
};

export type OfflineShareAccess = {
  hasActiveShare: boolean;
  shareUrl: string;
  shareGrants: CachedShareGrant[];
  /** True when shareState was missing and lock was forced. */
  failClosed: boolean;
};

/**
 * Resolve share/soft-lock for offline open.
 * Unknown/legacy `shareState` → fail closed (treat as locked) until revalidated online.
 * Caller must set `viewerId` from the real local session (never from `root.owner_id`).
 */
export function resolveOfflineShareAccess(record: CachedTaskRecord): OfflineShareAccess {
  if (record.shareState == null) {
    return {
      hasActiveShare: true,
      shareUrl: '',
      shareGrants: [],
      failClosed: true,
    };
  }
  return {
    hasActiveShare: Boolean(record.shareState.hasActiveShare),
    shareUrl: record.shareState.shareUrl ?? '',
    shareGrants: Array.isArray(record.shareState.shareGrants) ? record.shareState.shareGrants : [],
    failClosed: false,
  };
}

export function emptyShareState(): CachedShareState {
  return { hasActiveShare: false, shareUrl: '', shareGrants: [] };
}

export type TaskListItem = {
  id: string;
  title: string;
  updated_at: string;
  created_at?: string;
  is_favorite: boolean;
  org_id: string | null;
  org_visibility: string | null;
  model: Model | null;
  dirty: boolean;
  owner_id: string;
  /** Present only after merge with cloud: row exists in IDB but not in the cloud snapshot. */
  localOnly?: boolean;
};

/** Pure LRU trim — exported for unit tests. */
export function trimTaskLru(records: CachedTaskRecord[], max = OFFLINE_TASK_LRU_MAX): string[] {
  if (records.length <= max) return [];
  const sorted = [...records].sort(
    (a, b) => new Date(a.lastAccessAt).getTime() - new Date(b.lastAccessAt).getTime(),
  );
  const drop = sorted.slice(0, records.length - max);
  return drop.map((r) => r.id);
}

async function enforceLru(): Promise<void> {
  const backend = getOfflineBackend();
  const all = await backend.getAll<CachedTaskRecord>('tasks');
  if (all.length <= OFFLINE_TASK_LRU_MAX) return;
  // Prefer keeping dirty tasks; among equals, keep most recently accessed.
  const ranked = [...all].sort((a, b) => {
    if (a.dirty !== b.dirty) return a.dirty ? 1 : -1;
    return new Date(a.lastAccessAt).getTime() - new Date(b.lastAccessAt).getTime();
  });
  const toDrop = ranked.slice(0, ranked.length - OFFLINE_TASK_LRU_MAX);
  for (const rec of toDrop) {
    await backend.delete('tasks', rec.id);
  }
}

export async function putCachedTask(
  input: Omit<CachedTaskRecord, 'cachedAt' | 'lastAccessAt' | 'shareState'> & {
    cachedAt?: string;
    lastAccessAt?: string;
    /** When omitted, previous `shareState` is preserved (if any). Pass explicitly to set/clear. */
    shareState?: CachedShareState;
  },
): Promise<CachedTaskRecord> {
  const now = new Date().toISOString();
  const prev = await getOfflineBackend().get<CachedTaskRecord>('tasks', input.id);
  const record: CachedTaskRecord = {
    id: input.id,
    title: input.title,
    root: input.root,
    children: input.children,
    dirty: input.dirty,
    cachedAt: input.cachedAt ?? prev?.cachedAt ?? now,
    lastAccessAt: input.lastAccessAt ?? now,
    shareState: 'shareState' in input ? input.shareState : prev?.shareState,
  };
  await getOfflineBackend().put('tasks', record.id, record);
  await enforceLru();
  return record;
}

export async function touchCachedTask(id: string): Promise<void> {
  const prev = await getOfflineBackend().get<CachedTaskRecord>('tasks', id);
  if (!prev) return;
  await getOfflineBackend().put('tasks', id, {
    ...prev,
    lastAccessAt: new Date().toISOString(),
  });
}

export async function getCachedTask(id: string): Promise<CachedTaskRecord | null> {
  const rec = await getOfflineBackend().get<CachedTaskRecord>('tasks', id);
  return rec ?? null;
}

export async function listCachedTaskRecords(): Promise<CachedTaskRecord[]> {
  return getOfflineBackend().getAll<CachedTaskRecord>('tasks');
}

export async function listCachedTasks(ownerId?: string): Promise<TaskListItem[]> {
  const all = await listCachedTaskRecords();
  return all
    .filter((rec) => (ownerId ? rec.root.owner_id === ownerId : true))
    .map((rec) => ({
      id: rec.id,
      title: rec.title,
      updated_at: rec.root.updated_at ?? rec.lastAccessAt,
      created_at: rec.root.created_at ?? undefined,
      is_favorite: rec.root.is_favorite,
      org_id: rec.root.org_id,
      org_visibility: rec.root.org_visibility,
      model: rec.root.model,
      dirty: rec.dirty,
      owner_id: rec.root.owner_id,
    }))
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
}

type CloudTaskRow = {
  id: string;
  title: string;
  updated_at: string;
  created_at?: string;
  is_favorite: boolean;
  org_id: string | null;
  org_visibility: string | null;
  model: Model | null;
};

/**
 * Online list = cloud roots + dirty IDB roots missing from cloud (open/Retry still possible).
 * Matching ids pick up a dirty badge from cache.
 */
export function mergeCloudTasksWithDirtyLocal(
  cloud: CloudTaskRow[],
  cached: TaskListItem[],
): Array<CloudTaskRow & { dirty: boolean; localOnly: boolean; owner_id?: string }> {
  const byId = new Map(cached.map((c) => [c.id, c]));
  const cloudIds = new Set(cloud.map((r) => r.id));
  const merged: Array<CloudTaskRow & { dirty: boolean; localOnly: boolean; owner_id?: string }> =
    cloud.map((r) => ({
      ...r,
      dirty: byId.get(r.id)?.dirty ?? false,
      localOnly: false,
      owner_id: byId.get(r.id)?.owner_id,
    }));
  for (const c of cached) {
    if (!c.dirty || cloudIds.has(c.id)) continue;
    merged.push({
      id: c.id,
      title: c.title,
      updated_at: c.updated_at,
      created_at: c.created_at,
      is_favorite: c.is_favorite,
      org_id: c.org_id,
      org_visibility: c.org_visibility as CloudTaskRow['org_visibility'],
      model: c.model,
      dirty: true,
      localOnly: true,
      owner_id: c.owner_id,
    });
  }
  return merged.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
}

/** Resolve a root or child node from the offline task cache. */
export async function findCachedNodeView(
  id: string,
): Promise<{ id: string; title: string; result: SolveResult | null; model: Model | null } | null> {
  const direct = await getCachedTask(id);
  if (direct) {
    return {
      id: direct.root.id,
      title: direct.root.title,
      result: direct.root.result,
      model: direct.root.model,
    };
  }
  const all = await listCachedTaskRecords();
  for (const rec of all) {
    const child = rec.children.find((c) => c.id === id);
    if (child) {
      return {
        id: child.id,
        title: child.title,
        result: child.result,
        model: child.model,
      };
    }
  }
  return null;
}

export async function setCachedTaskDirty(id: string, dirty: boolean): Promise<void> {
  const prev = await getOfflineBackend().get<CachedTaskRecord>('tasks', id);
  if (!prev) return;
  await getOfflineBackend().put('tasks', id, {
    ...prev,
    dirty,
    lastAccessAt: new Date().toISOString(),
  });
}

export async function deleteCachedTask(id: string): Promise<void> {
  await getOfflineBackend().delete('tasks', id);
}

export async function clearCachedTasks(): Promise<void> {
  await getOfflineBackend().clear('tasks');
}
