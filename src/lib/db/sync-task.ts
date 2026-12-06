import { supabase } from '$lib/db/supabase';
import {
  listCachedTaskRecords,
  setCachedTaskDirty,
  type CachedSolveNode,
  type CachedTaskRecord,
} from '$lib/db/offline-tasks';
import { DEFAULT_NETWORK_TIMEOUT_MS, isLikelyNetworkFailure, withTimeout } from '$lib/online';

export type PushResult = { ok: true } | { ok: false; error: string; network: boolean };

export type SyncSummary = { synced: number; conflicts: number; failed: number };

function toRow(n: CachedSolveNode) {
  return {
    id: n.id,
    owner_id: n.owner_id,
    parent_id: n.parent_id,
    kind: n.kind,
    title: n.title,
    model: n.model,
    result: n.result,
    solver_meta: n.solver_meta ?? null,
    mutation: n.mutation,
    org_id: n.org_id,
    org_visibility: n.org_visibility,
    is_favorite: n.is_favorite,
    what_if_generation: n.what_if_generation,
    active_what_if_generation: n.active_what_if_generation,
    deleted_at: n.deleted_at,
    updated_at: n.updated_at ?? new Date().toISOString(),
  };
}

/**
 * Push a cached task tree to the cloud: root is upserted (insert when it never reached
 * the server), children are upserted when new or when their soft-delete state differs.
 */
export async function pushTaskTree(
  root: CachedSolveNode,
  children: CachedSolveNode[],
): Promise<PushResult> {
  try {
    const { error: rootErr } = await withTimeout(
      supabase.from('solve_nodes').upsert(toRow(root), { onConflict: 'id' }),
      DEFAULT_NETWORK_TIMEOUT_MS,
    );
    if (rootErr) {
      return { ok: false, error: rootErr.message, network: isLikelyNetworkFailure(rootErr) };
    }
    if (children.length === 0) return { ok: true };

    const { data: cloudKids, error: kidsErr } = await withTimeout(
      supabase.from('solve_nodes').select('id, deleted_at').eq('parent_id', root.id),
      DEFAULT_NETWORK_TIMEOUT_MS,
    );
    if (kidsErr) {
      return { ok: false, error: kidsErr.message, network: isLikelyNetworkFailure(kidsErr) };
    }
    const cloud = new Map(
      ((cloudKids ?? []) as Array<{ id: string; deleted_at: string | null }>).map((k) => [
        k.id,
        k.deleted_at ?? null,
      ]),
    );
    const pending = children.filter(
      (c) => !cloud.has(c.id) || (cloud.get(c.id) ?? null) !== (c.deleted_at ?? null),
    );
    if (pending.length === 0) return { ok: true };

    const { error: upErr } = await withTimeout(
      supabase.from('solve_nodes').upsert(pending.map(toRow), { onConflict: 'id' }),
      DEFAULT_NETWORK_TIMEOUT_MS,
    );
    if (upErr) {
      return { ok: false, error: upErr.message, network: isLikelyNetworkFailure(upErr) };
    }
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : String(e),
      network: isLikelyNetworkFailure(e),
    };
  }
}

/**
 * Background sync of dirty cached tasks owned by `userId`.
 * Rows whose cloud copy is newer than the local edit are left dirty — the task page
 * shows the keep-local / take-server dialog on open.
 */
export async function syncDirtyTasks(userId: string): Promise<SyncSummary> {
  const summary: SyncSummary = { synced: 0, conflicts: 0, failed: 0 };
  const records = (await listCachedTaskRecords()).filter(
    (r: CachedTaskRecord) => r.dirty && r.root.owner_id === userId,
  );
  for (const rec of records) {
    try {
      const { data: cloudRoot, error } = await withTimeout(
        supabase.from('solve_nodes').select('id, updated_at').eq('id', rec.id).maybeSingle(),
        DEFAULT_NETWORK_TIMEOUT_MS,
      );
      if (error) {
        summary.failed += 1;
        if (isLikelyNetworkFailure(error)) break;
        continue;
      }
      if (cloudRoot) {
        const cloudAt = new Date((cloudRoot as { updated_at: string }).updated_at).getTime();
        const localAt = new Date(rec.root.updated_at ?? 0).getTime();
        if (cloudAt > localAt) {
          summary.conflicts += 1;
          continue;
        }
      }
      const res = await pushTaskTree(rec.root, rec.children);
      if (!res.ok) {
        summary.failed += 1;
        if (res.network) break;
        continue;
      }
      await setCachedTaskDirty(rec.id, false);
      summary.synced += 1;
    } catch {
      summary.failed += 1;
      break;
    }
  }
  return summary;
}
