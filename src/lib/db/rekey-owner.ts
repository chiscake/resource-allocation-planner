import { getOfflineBackend } from '$lib/db/offline-idb';
import {
  clearOfflineComparisons,
  loadOfflineComparisons,
  saveOfflineComparisons,
} from '$lib/db/offline-comparisons';
import {
  clearPersonalTemplatesCache,
  loadPersonalTemplatesCache,
  savePersonalTemplatesCache,
} from '$lib/db/offline-templates';
import { listCachedTaskRecords } from '$lib/db/offline-tasks';

/**
 * Move offline data owned by `from` to `to` (tasks, personal templates, comparisons).
 * Used when the offline demo persona id differs from the real Auth id after sign-in.
 */
export async function rekeyOwner(from: string, to: string): Promise<void> {
  if (!from || !to || from === to) return;
  const backend = getOfflineBackend();

  for (const rec of await listCachedTaskRecords()) {
    const touches = rec.root.owner_id === from || rec.children.some((c) => c.owner_id === from);
    if (!touches) continue;
    await backend.put('tasks', rec.id, {
      ...rec,
      root: rec.root.owner_id === from ? { ...rec.root, owner_id: to } : rec.root,
      children: rec.children.map((c) => (c.owner_id === from ? { ...c, owner_id: to } : c)),
    });
  }

  const fromTemplates = await loadPersonalTemplatesCache(from);
  if (fromTemplates) {
    const toTemplates = await loadPersonalTemplatesCache(to);
    const have = new Set((toTemplates?.rows ?? []).map((r) => r.id));
    await savePersonalTemplatesCache(to, [
      ...(toTemplates?.rows ?? []),
      ...fromTemplates.rows.filter((r) => !have.has(r.id)),
    ]);
    await clearPersonalTemplatesCache(from);
  }

  const fromCmp = await loadOfflineComparisons(from);
  if (fromCmp) {
    const toCmp = await loadOfflineComparisons(to);
    const have = new Set((toCmp?.rows ?? []).map((r) => r.id));
    await saveOfflineComparisons(to, [
      ...(toCmp?.rows ?? []),
      ...fromCmp.rows.filter((r) => !have.has(r.id)),
    ]);
    await clearOfflineComparisons(from);
  }
}
