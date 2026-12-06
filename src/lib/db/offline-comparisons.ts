import { getOfflineBackend } from '$lib/db/offline-idb';
import { nodeIdsEqual } from '$lib/domain';

export type OfflineSavedComparison = {
  id: string;
  node_ids: string[];
  created_at: string;
  /** Created offline; not yet inserted into `comparisons` (cleared by sync). */
  localOnly?: boolean;
};

export type OfflineComparisonsSnapshot = {
  userId: string;
  rows: OfflineSavedComparison[];
  savedAt: string;
};

function comparisonsMetaKey(userId: string): string {
  return `comparisons:${userId}`;
}

export async function loadOfflineComparisons(
  userId: string,
): Promise<OfflineComparisonsSnapshot | null> {
  const snap = await getOfflineBackend().get<OfflineComparisonsSnapshot>(
    'meta',
    comparisonsMetaKey(userId),
  );
  if (!snap || snap.userId !== userId) return null;
  return snap;
}

export async function saveOfflineComparisons(
  userId: string,
  rows: OfflineSavedComparison[],
): Promise<OfflineComparisonsSnapshot> {
  const snap: OfflineComparisonsSnapshot = {
    userId,
    rows,
    savedAt: new Date().toISOString(),
  };
  await getOfflineBackend().put('meta', comparisonsMetaKey(userId), snap);
  return snap;
}

/** Dedupe by ordered node_ids; bump created_at or insert when ≥2. */
export async function persistOfflineComparison(
  userId: string,
  ids: string[],
): Promise<OfflineComparisonsSnapshot | null> {
  if (ids.length < 2) return loadOfflineComparisons(userId);
  const prev = await loadOfflineComparisons(userId);
  const rows = [...(prev?.rows ?? [])];
  const match = rows.find((row) => nodeIdsEqual(row.node_ids ?? [], ids));
  const now = new Date().toISOString();
  if (match) {
    match.created_at = now;
  } else {
    rows.unshift({
      id: crypto.randomUUID(),
      node_ids: [...ids],
      created_at: now,
      localOnly: true,
    });
  }
  rows.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return saveOfflineComparisons(userId, rows.slice(0, 20));
}

export async function deleteOfflineComparison(userId: string, id: string): Promise<void> {
  const prev = await loadOfflineComparisons(userId);
  if (!prev) return;
  await saveOfflineComparisons(
    userId,
    prev.rows.filter((r) => r.id !== id),
  );
}

export async function clearOfflineComparisons(userId: string): Promise<void> {
  await getOfflineBackend().delete('meta', comparisonsMetaKey(userId));
}
