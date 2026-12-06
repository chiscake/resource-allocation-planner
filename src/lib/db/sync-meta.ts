import { supabase } from '$lib/db/supabase';
import { loadOfflineComparisons, saveOfflineComparisons } from '$lib/db/offline-comparisons';
import { loadPersonalTemplatesCache, savePersonalTemplatesCache } from '$lib/db/offline-templates';
import { DEFAULT_NETWORK_TIMEOUT_MS, isLikelyNetworkFailure, withTimeout } from '$lib/online';
import { nodeIdsEqual } from '$lib/domain';
import type { SyncSummary } from '$lib/db/sync-task';

/** Push dirty / local-only personal templates (conflict-safe like tasks). */
export async function syncDirtyTemplates(userId: string): Promise<SyncSummary> {
  const summary: SyncSummary = { synced: 0, conflicts: 0, failed: 0 };
  const snap = await loadPersonalTemplatesCache(userId);
  if (!snap) return summary;
  const rows = [...snap.rows];
  let changed = false;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if ((!row.dirty && !row.localOnly) || !row.model || row.system_kind) continue;
    try {
      const { data: cloud, error } = await withTimeout(
        supabase.from('templates').select('id, updated_at').eq('id', row.id).maybeSingle(),
        DEFAULT_NETWORK_TIMEOUT_MS,
      );
      if (error) {
        summary.failed += 1;
        if (isLikelyNetworkFailure(error)) break;
        continue;
      }
      if (cloud && !row.localOnly) {
        const cloudAt = new Date((cloud as { updated_at: string }).updated_at).getTime();
        const localAt = new Date(row.updated_at ?? 0).getTime();
        if (cloudAt > localAt) {
          summary.conflicts += 1;
          continue;
        }
      }
      const { error: upErr } = await withTimeout(
        supabase.from('templates').upsert(
          {
            id: row.id,
            owner_id: userId,
            title: row.title,
            system_kind: null,
            model: row.model,
            what_if: row.model.what_if_defaults ?? null,
            updated_at: row.updated_at ?? new Date().toISOString(),
          },
          { onConflict: 'id' },
        ),
        DEFAULT_NETWORK_TIMEOUT_MS,
      );
      if (upErr) {
        summary.failed += 1;
        if (isLikelyNetworkFailure(upErr)) break;
        continue;
      }
      rows[i] = { ...row, dirty: false, localOnly: false };
      changed = true;
      summary.synced += 1;
    } catch {
      summary.failed += 1;
      break;
    }
  }
  if (changed) await savePersonalTemplatesCache(userId, rows);
  return summary;
}

/** Insert comparisons created offline when the same ordered ids are not already in the cloud. */
export async function syncOfflineComparisons(userId: string): Promise<SyncSummary> {
  const summary: SyncSummary = { synced: 0, conflicts: 0, failed: 0 };
  const snap = await loadOfflineComparisons(userId);
  const pending = (snap?.rows ?? []).filter((r) => r.localOnly);
  if (!snap || pending.length === 0) return summary;
  try {
    const { data: existing, error } = await withTimeout(
      supabase.from('comparisons').select('id, node_ids').eq('owner_id', userId).limit(200),
      DEFAULT_NETWORK_TIMEOUT_MS,
    );
    if (error) {
      summary.failed += pending.length;
      return summary;
    }
    const cloudRows = (existing ?? []) as Array<{ id: string; node_ids: string[] }>;
    const done = new Set<string>();
    for (const row of pending) {
      const twin = cloudRows.find((c) => nodeIdsEqual(c.node_ids ?? [], row.node_ids));
      if (!twin) {
        const { error: insErr } = await withTimeout(
          supabase.from('comparisons').insert({
            id: row.id,
            owner_id: userId,
            node_ids: row.node_ids,
            created_at: row.created_at,
          }),
          DEFAULT_NETWORK_TIMEOUT_MS,
        );
        if (insErr) {
          summary.failed += 1;
          if (isLikelyNetworkFailure(insErr)) break;
          continue;
        }
        summary.synced += 1;
      }
      done.add(row.id);
    }
    await saveOfflineComparisons(
      userId,
      snap.rows.map((r) => (done.has(r.id) ? { ...r, localOnly: false } : r)),
    );
  } catch {
    summary.failed += pending.length;
  }
  return summary;
}
