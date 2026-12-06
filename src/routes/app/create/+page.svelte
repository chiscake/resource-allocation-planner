<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { supabase } from '$lib/db/supabase';
  import { getLocalUser } from '$lib/db/local-session';
  import { createSolveNode, modelFromTemplate } from '$lib/db/create-solve-node';
  import {
    DEFAULT_NETWORK_TIMEOUT_MS,
    isLikelyNetworkFailure,
    networkFailureMessage,
    withTimeout,
  } from '$lib/online';
  import { isAppOffline } from '$lib/connectivity.svelte';
  import { findCachedTemplateRow } from '$lib/db/offline-templates';
  import { trackWrite } from '$lib/db/inflight-writes';
  import { getCachedTask, putCachedTask, type CachedSolveNode } from '$lib/db/offline-tasks';
  import {
    blankTaskDraft,
    clearTaskDraft,
    loadTaskDraft,
    resetTaskDraftToBlank,
    saveTaskDraft,
    type TaskDraft,
  } from '$lib/db/task-draft';
  import Button from '$lib/components/ui/Button.svelte';
  import ConfirmModal from '$lib/components/ui/ConfirmModal.svelte';
  import { Eraser } from '@lucide/svelte';
  import { recordPublicTemplateUse } from '$lib/db/template-uses';
  import { solveModel, runMutations } from '$lib/api/solve';
  import { logSolverMismatches } from '$lib/db/solver-mismatch';
  import { cloneModel, KIND_SENSITIVITY, KIND_WHAT_IF_BASE, type Model } from '$lib/domain';
  import { t } from '$lib/i18n';
  import SolveWorkspace from '$lib/components/model/SolveWorkspace.svelte';
  import PageHeader from '$lib/components/ui/PageHeader.svelte';
  import {
    createSolveSession,
    type SolveTransport,
  } from '$lib/components/model/solve-session.svelte';
  import type { VerifyReport } from '$lib/solver/verify';

  let title = $state(t('newTask'));
  let clearConfirmOpen = $state(false);
  let draftHint = $state(true);
  let ready = $state(false);
  const session = createSolveSession();

  const cloudTransport: SolveTransport = {
    solve: (model, method, opts) =>
      solveModel(model, {
        method,
        engine: opts?.engine,
        cloud: opts?.cloud,
        options: opts?.options,
      }),
    runMutations: (model, mutations, method, opts) =>
      runMutations(model, mutations, {
        method,
        engine: opts?.engine,
        cloud: opts?.cloud,
        options: opts?.options,
      }),
  };

  function persistLocal() {
    if (!session.model) return;
    const draft: TaskDraft = {
      title: title.trim() || t('newTask'),
      model: cloneModel(session.model),
      templateId: page.url.searchParams.get('template'),
      activeTab: session.activeTab,
      includeSensitivity: session.includeSensitivity,
      updated_at: new Date().toISOString(),
    };
    saveTaskDraft(draft);
  }

  function applyDraft(draft: TaskDraft) {
    title = draft.title || t('newTask');
    session.hydrate({
      model: draft.model,
      result: null,
      activeTab: draft.activeTab ?? 'plan',
      includeSensitivity: draft.includeSensitivity ?? false,
      whatIfItems: [],
    });
  }

  async function loadTemplateIntoDraft(templateId: string): Promise<boolean> {
    try {
      if (!isAppOffline()) {
        const { data, error: qErr } = await withTimeout(
          supabase
            .from('templates')
            .select('id, title, model, what_if, system_kind')
            .eq('id', templateId)
            .is('deleted_at', null)
            .single(),
          DEFAULT_NETWORK_TIMEOUT_MS,
        );
        if (!qErr && data) {
          try {
            await withTimeout(recordPublicTemplateUse(templateId), DEFAULT_NETWORK_TIMEOUT_MS);
          } catch {
            /* use tracking is best-effort offline */
          }
          applyDraft({
            title: data.title,
            model: modelFromTemplate(data),
            templateId,
            activeTab: 'plan',
            includeSensitivity: false,
            updated_at: new Date().toISOString(),
          });
          persistLocal();
          return true;
        }
        if (qErr && !isLikelyNetworkFailure(qErr)) {
          session.error = qErr.message;
          return false;
        }
      }
    } catch (e) {
      if (!isLikelyNetworkFailure(e)) {
        session.error = networkFailureMessage(e, t('templatesOfflineBody'));
        return false;
      }
    }
    const user = await getLocalUser();
    const cached = await findCachedTemplateRow(templateId, user?.id);
    if (cached?.model) {
      applyDraft({
        title: cached.title,
        model: modelFromTemplate({ model: cached.model, what_if: null }),
        templateId,
        activeTab: 'plan',
        includeSensitivity: false,
        updated_at: new Date().toISOString(),
      });
      persistLocal();
      return true;
    }
    session.error = t('templatesCacheEmpty');
    return false;
  }

  onMount(() => {
    void (async () => {
      const user = await getLocalUser();
      if (!user) {
        await goto('/login');
        return;
      }
      session.loadRoundPref();
      const templateId = page.url.searchParams.get('template');
      if (templateId) {
        const ok = await loadTemplateIntoDraft(templateId);
        if (!ok) {
          const existing = loadTaskDraft();
          applyDraft(existing ?? blankTaskDraft());
        }
      } else {
        const existing = loadTaskDraft();
        applyDraft(existing ?? blankTaskDraft());
        persistLocal();
      }
      ready = true;
    })();
  });

  function onModelChange(next: Model) {
    session.replaceModel(next);
    persistLocal();
  }

  function onWhatIfChange(field: Parameters<typeof session.updateWhatIf>[0], raw: string) {
    session.updateWhatIf(field, raw);
    persistLocal();
  }

  function renameDraft(nextTitle: string) {
    const trimmed = nextTitle.trim();
    if (!trimmed) return;
    title = trimmed;
    persistLocal();
  }

  async function clearDraft() {
    const draft = resetTaskDraftToBlank();
    applyDraft(draft);
    draftHint = true;
    session.error = '';
    if (page.url.searchParams.has('template')) {
      await goto('/app/create', { replaceState: true });
    }
  }

  function doSolve(cloud = false): Promise<void> {
    return trackWrite(doSolveInner(cloud));
  }

  async function doSolveInner(cloud = false) {
    let createdId: string | null = null;
    const cycle = await session.runSolveCycle(cloudTransport, {
      cloud,
      afterSolve: async ({ model, result, response }) => {
        const created = await createSolveNode(model, title.trim() || t('newTask'), {
          result: result ?? null,
          solver_meta: response.solver_meta ?? null,
        });
        if ('error' in created) {
          session.error = created.error;
          persistLocal();
          return false;
        }
        createdId = created.id;
        return true;
      },
      onVerify: async (report: VerifyReport) => {
        if (!report.anyMismatch || !createdId) return;
        const rows = [];
        if (report.root && report.root.diff.kind === 'mismatch') {
          rows.push({
            solve_node_id: createdId,
            method: 'lp',
            label: 'root',
            native_z: report.root.native.result?.Z ?? null,
            library_z: report.root.library.result?.Z ?? null,
            max_abs_dx: report.root.diff.maxAbsDx,
          });
        }
        for (const item of report.items) {
          if (item.diff.kind !== 'mismatch') continue;
          rows.push({
            solve_node_id: createdId,
            method: 'lp',
            label: item.label,
            native_z: item.native.result?.Z ?? null,
            library_z: item.library.result?.Z ?? null,
            max_abs_dx: item.diff.maxAbsDx,
          });
        }
        await logSolverMismatches(rows);
      },
    });
    if (!cycle || !createdId) return;

    if (cycle.mutationsResponse?.status === 'done' && cycle.model) {
      const user = await getLocalUser();
      if (user) {
        const stamp = new Date().toISOString();
        const kid = (
          fields: Pick<CachedSolveNode, 'kind' | 'title' | 'model' | 'mutation' | 'result'> & {
            solver_meta: CachedSolveNode['solver_meta'];
          },
        ): CachedSolveNode => ({
          id: crypto.randomUUID(),
          parent_id: createdId,
          org_id: null,
          org_visibility: null,
          is_favorite: false,
          owner_id: user.id,
          deleted_at: null,
          active_what_if_generation: null,
          what_if_generation: 1,
          updated_at: stamp,
          created_at: null,
          ...fields,
        });
        const kids: CachedSolveNode[] = [
          kid({
            kind: KIND_WHAT_IF_BASE,
            title: t('whatIf'),
            model: cycle.model,
            mutation: null,
            result: cycle.result ?? null,
            solver_meta: cycle.response.solver_meta ?? null,
          }),
          ...cycle.mutationsResponse.items.map((item) =>
            kid({
              kind: KIND_SENSITIVITY,
              title: item.mutation.label ?? item.mutation.kind,
              model: item.model,
              mutation: item.mutation,
              result: item.response.result ?? null,
              solver_meta: item.response.solver_meta,
            }),
          ),
        ];
        let saved = false;
        if (!isAppOffline()) {
          try {
            const rows = kids.map(
              ({ created_at: _c, active_what_if_generation: _a, updated_at: _u, ...r }) => r,
            );
            const { error: insErr } = await withTimeout(
              supabase.from('solve_nodes').insert(rows),
              DEFAULT_NETWORK_TIMEOUT_MS,
            );
            if (!insErr) {
              const { error: upErr } = await withTimeout(
                supabase
                  .from('solve_nodes')
                  .update({ active_what_if_generation: 1 })
                  .eq('id', createdId),
                DEFAULT_NETWORK_TIMEOUT_MS,
              );
              saved = !upErr;
            }
          } catch {
            saved = false;
          }
        }
        if (!saved) {
          // Root may be local-only (offline create): keep the pack in the dirty cache for sync.
          const rec = await getCachedTask(createdId);
          if (rec) {
            await putCachedTask({
              ...rec,
              root: { ...rec.root, active_what_if_generation: 1 },
              children: kids,
              dirty: true,
            });
          }
        }
      }
    }

    clearTaskDraft();
    await goto(`/app/task/${createdId}`, { replaceState: true });
  }
</script>

{#if !ready || !session.model}
  <p class="text-sm text-text-muted">…</p>
{:else}
  <section class="mx-auto flex w-full max-w-6xl flex-col gap-6">
    <PageHeader
      {title}
      editable
      ontitlecommit={renameDraft}
      description={draftHint ? t('draftNotSavedHint') : undefined}
    >
      {#snippet actions()}
        <Button
          variant="secondary"
          class="px-2.5! py-2.5!"
          disabled={session.busy}
          aria-label={t('clearDraft')}
          title={t('clearDraftHint')}
          onclick={() => (clearConfirmOpen = true)}
        >
          <Eraser size={18} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      {/snippet}
    </PageHeader>

    <SolveWorkspace
      {session}
      {title}
      showCloudSplit
      {onModelChange}
      {onWhatIfChange}
      onSolve={() => void doSolve(false)}
      onSolveCloud={() => void doSolve(true)}
    >
      {#snippet matrixFooter()}
        <p class="mt-3 text-xs text-text-soft">{t('draftPersistOnSolve')}</p>
      {/snippet}
    </SolveWorkspace>
  </section>

  <ConfirmModal
    bind:open={clearConfirmOpen}
    title={t('confirmClearDraftTitle')}
    body={t('confirmClearDraftBody')}
    confirmLabel={t('clearDraft')}
    onconfirm={clearDraft}
  />
{/if}
