import { syncDirtyTasks, type SyncSummary } from '$lib/db/sync-task';
import { syncDirtyTemplates, syncOfflineComparisons } from '$lib/db/sync-meta';

/** Tasks first (comparisons reference task ids), then templates, then comparisons. */
export async function syncAll(userId: string): Promise<SyncSummary> {
  const total: SyncSummary = { synced: 0, conflicts: 0, failed: 0 };
  for (const run of [syncDirtyTasks, syncDirtyTemplates, syncOfflineComparisons]) {
    const res = await run(userId);
    total.synced += res.synced;
    total.conflicts += res.conflicts;
    total.failed += res.failed;
  }
  return total;
}
