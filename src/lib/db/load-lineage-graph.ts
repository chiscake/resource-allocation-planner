import {
  buildLineageGraph,
  KIND_SENSITIVITY,
  type LineageGraph,
  type LineageSolveRow,
} from '$lib/domain';
import { isAppOffline } from '$lib/connectivity.svelte';
import { listCachedTaskRecords, type CachedSolveNode } from '$lib/db/offline-tasks';
import { supabase } from '$lib/db/supabase';

const ROOT_SELECT =
  'id, owner_id, parent_id, kind, title, model, result, mutation, deleted_at, forked_from_id, fork_kind, fork_source_title, fork_source_z';

const CHILD_SELECT = 'id, owner_id, parent_id, kind, title, model, result, mutation, deleted_at';

function cachedNodeToLineageRow(node: CachedSolveNode): LineageSolveRow {
  return {
    id: node.id,
    owner_id: node.owner_id,
    parent_id: node.parent_id,
    kind: node.kind,
    title: node.title,
    model: node.model,
    result: node.result,
    mutation: node.mutation,
    deleted_at: node.deleted_at,
    solver_meta: node.solver_meta ?? null,
  };
}

/** Build lineage from IndexedDB task trees (own roots + cached sensitivity kids). */
export async function loadLineageGraphFromCache(userId: string): Promise<LineageGraph> {
  const records = await listCachedTaskRecords();
  const mine = records.filter(
    (r) => r.root.owner_id === userId && r.root.parent_id == null && !r.root.deleted_at,
  );
  const myRoots = mine.map((r) => cachedNodeToLineageRow(r.root));
  const mySensitivity = mine.flatMap((r) =>
    r.children
      .filter((c) => c.kind === KIND_SENSITIVITY && !c.deleted_at)
      .map((c) => cachedNodeToLineageRow(c)),
  );
  return buildLineageGraph({
    myUserId: userId,
    myRoots,
    mySensitivity,
    fetchedSources: [],
  });
}

/**
 * Load lineage graph for the signed-in user (own roots + live sensitivity + fork sources).
 * Offline → IndexedDB task cache (fork sources may be missing).
 */
export async function loadLineageGraphForUser(userId: string): Promise<LineageGraph> {
  if (isAppOffline()) {
    return loadLineageGraphFromCache(userId);
  }

  const { data: roots, error: rootErr } = await supabase
    .from('solve_nodes')
    .select(ROOT_SELECT)
    .eq('owner_id', userId)
    .is('parent_id', null)
    .is('deleted_at', null);

  if (rootErr) {
    // Network/RLS miss with a warm cache — prefer local trees over hard fail.
    try {
      return await loadLineageGraphFromCache(userId);
    } catch {
      throw new Error(rootErr.message);
    }
  }

  const myRoots = (roots ?? []) as LineageSolveRow[];
  const rootIds = myRoots.map((r) => r.id);

  let mySensitivity: LineageSolveRow[] = [];
  if (rootIds.length) {
    const { data: kids, error: kidErr } = await supabase
      .from('solve_nodes')
      .select(CHILD_SELECT)
      .in('parent_id', rootIds)
      .eq('kind', KIND_SENSITIVITY)
      .is('deleted_at', null);
    if (kidErr) throw new Error(kidErr.message);
    mySensitivity = (kids ?? []) as LineageSolveRow[];
  }

  const sourceIds = [
    ...new Set(
      myRoots
        .map((r) => r.forked_from_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0),
    ),
  ];

  let fetchedSources: LineageSolveRow[] = [];
  if (sourceIds.length) {
    const { data: sources } = await supabase
      .from('solve_nodes')
      .select(ROOT_SELECT)
      .in('id', sourceIds);
    // Partial RLS: missing rows become synthetics in buildLineageGraph.
    fetchedSources = (sources ?? []) as LineageSolveRow[];
  }

  return buildLineageGraph({
    myUserId: userId,
    myRoots,
    mySensitivity,
    fetchedSources,
  });
}
