<script lang="ts">
  import { supabase } from '$lib/db/supabase';
  import { isAppOffline } from '$lib/connectivity.svelte';
  import { isLikelyNetworkFailure, networkFailureMessage } from '$lib/online';
  import { t } from '$lib/i18n';
  import Button from '$lib/components/ui/Button.svelte';

  export type CommentRow = {
    id: string;
    body: string;
    author_id: string;
    created_at: string;
    updated_at?: string;
    author_name: string;
  };

  /** Raw rows from get_shared_node (display_name may be null). */
  export type PublicCommentRow = {
    id: string;
    body: string;
    author_id: string;
    created_at: string;
    display_name?: string | null;
  };

  let {
    nodeId = '',
    isNodeOwner = false,
    readOnly = false,
    shareToken = '',
    initialComments = null,
    class: className = '',
  }: {
    nodeId?: string;
    isNodeOwner?: boolean;
    /** Hide compose (e.g. guest on public share). */
    readOnly?: boolean;
    /** Public share: load/post/delete via token RPCs (no direct table access). */
    shareToken?: string;
    /** Seed rows before first RPC reload (optional). */
    initialComments?: PublicCommentRow[] | null;
    class?: string;
  } = $props();

  let comments = $state<CommentRow[]>([]);
  let draft = $state('');
  let busy = $state(false);
  let error = $state('');
  let offlineHint = $state(false);
  let userId = $state<string | null>(null);
  let seeded = $state(false);

  const composeBlocked = $derived(readOnly || offlineHint || isAppOffline());

  function mapPublic(rows: PublicCommentRow[]): CommentRow[] {
    return rows.map((r) => ({
      id: r.id,
      body: r.body,
      author_id: r.author_id,
      created_at: r.created_at,
      author_name:
        typeof r.display_name === 'string' && r.display_name.trim()
          ? r.display_name.trim()
          : t('commentsAuthorFallback'),
    }));
  }

  function markOfflineUnavailable() {
    offlineHint = true;
    error = '';
    comments = [];
  }

  async function loadFromShareToken() {
    if (isAppOffline()) {
      markOfflineUnavailable();
      return;
    }
    try {
      const { data: auth } = await supabase.auth.getUser();
      userId = auth.user?.id ?? null;
      const { data, error: qErr } = await supabase.rpc('get_shared_node', {
        p_token: shareToken,
      });
      if (qErr || !data?.length) {
        if (isLikelyNetworkFailure(qErr)) {
          markOfflineUnavailable();
          return;
        }
        error = qErr?.message ?? t('shareUnavailable');
        return;
      }
      offlineHint = false;
      const row = data[0] as { comments?: PublicCommentRow[] | null };
      comments = mapPublic(Array.isArray(row.comments) ? row.comments : []);
    } catch (e) {
      if (isLikelyNetworkFailure(e)) {
        markOfflineUnavailable();
        return;
      }
      error = networkFailureMessage(e, t('commentsOfflineHint'));
    }
  }

  async function load() {
    error = '';
    offlineHint = false;
    if (shareToken) {
      if (!seeded && initialComments != null) {
        comments = mapPublic(initialComments);
        seeded = true;
        if (isAppOffline()) {
          offlineHint = true;
          return;
        }
        try {
          const { data: auth } = await supabase.auth.getUser();
          userId = auth.user?.id ?? null;
        } catch {
          userId = null;
        }
        return;
      }
      await loadFromShareToken();
      return;
    }
    if (initialComments != null) {
      comments = mapPublic(initialComments);
      userId = null;
      return;
    }
    if (!nodeId) {
      comments = [];
      return;
    }
    if (isAppOffline()) {
      markOfflineUnavailable();
      return;
    }
    try {
      const { data: auth } = await supabase.auth.getUser();
      userId = auth.user?.id ?? null;
      const { data, error: qErr } = await supabase
        .from('node_comments')
        .select('id, body, author_id, created_at, updated_at')
        .eq('node_id', nodeId)
        .order('created_at', { ascending: true });
      if (qErr) {
        if (isLikelyNetworkFailure(qErr)) {
          markOfflineUnavailable();
          return;
        }
        error = qErr.message;
        comments = [];
        return;
      }
      offlineHint = false;
      const rows = (data ?? []) as Omit<CommentRow, 'author_name'>[];
      const authorIds = [...new Set(rows.map((r) => r.author_id))];
      const nameById = new Map<string, string>();
      if (authorIds.length) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, display_name')
          .in('id', authorIds);
        for (const p of profiles ?? []) {
          const name = typeof p.display_name === 'string' ? p.display_name.trim() : '';
          nameById.set(p.id, name || t('commentsAuthorFallback'));
        }
      }
      comments = rows.map((r) => ({
        ...r,
        author_name: nameById.get(r.author_id) ?? t('commentsAuthorFallback'),
      }));
    } catch (e) {
      if (isLikelyNetworkFailure(e)) {
        markOfflineUnavailable();
        return;
      }
      error = networkFailureMessage(e, t('commentsOfflineHint'));
      comments = [];
    }
  }

  $effect(() => {
    void nodeId;
    void shareToken;
    void initialComments;
    void load();
  });

  async function submit() {
    if (composeBlocked) return;
    const body = draft.trim();
    if (!body || busy) return;
    busy = true;
    error = '';
    try {
      if (isAppOffline()) {
        markOfflineUnavailable();
        return;
      }
      if (shareToken) {
        const { error: rpcErr } = await supabase.rpc('add_comment_by_share_token', {
          p_token: shareToken,
          p_body: body,
        });
        if (rpcErr) {
          if (isLikelyNetworkFailure(rpcErr)) {
            markOfflineUnavailable();
            return;
          }
          error = rpcErr.message.includes('not authenticated') ? t('noSession') : rpcErr.message;
          return;
        }
        draft = '';
        seeded = true;
        await loadFromShareToken();
        return;
      }
      if (!nodeId) return;
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) {
        error = t('noSession');
        return;
      }
      const { error: insErr } = await supabase.from('node_comments').insert({
        node_id: nodeId,
        author_id: auth.user.id,
        body,
      });
      if (insErr) {
        if (isLikelyNetworkFailure(insErr)) {
          markOfflineUnavailable();
          return;
        }
        error = insErr.message;
        return;
      }
      draft = '';
      await load();
    } catch (e) {
      if (isLikelyNetworkFailure(e)) {
        markOfflineUnavailable();
        return;
      }
      error = networkFailureMessage(e, t('commentsOfflineHint'));
    } finally {
      busy = false;
    }
  }

  async function remove(id: string) {
    if (readOnly || offlineHint || isAppOffline()) return;
    busy = true;
    error = '';
    try {
      if (shareToken) {
        const { error: rpcErr } = await supabase.rpc('delete_own_comment_by_share_token', {
          p_token: shareToken,
          p_comment_id: id,
        });
        if (rpcErr) {
          if (isLikelyNetworkFailure(rpcErr)) {
            markOfflineUnavailable();
            return;
          }
          error = rpcErr.message;
          return;
        }
        await loadFromShareToken();
        return;
      }
      const { error: delErr } = await supabase.from('node_comments').delete().eq('id', id);
      if (delErr) {
        if (isLikelyNetworkFailure(delErr)) {
          markOfflineUnavailable();
          return;
        }
        error = delErr.message;
        return;
      }
      await load();
    } catch (e) {
      if (isLikelyNetworkFailure(e)) {
        markOfflineUnavailable();
        return;
      }
      error = networkFailureMessage(e, t('commentsOfflineHint'));
    } finally {
      busy = false;
    }
  }

  async function removeAll() {
    if (readOnly || offlineHint || isAppOffline()) return;
    if (!isNodeOwner || busy || comments.length === 0 || !nodeId || shareToken) return;
    busy = true;
    error = '';
    try {
      const { error: delErr } = await supabase.rpc('delete_node_comments', {
        p_node_id: nodeId,
      });
      if (delErr) {
        if (isLikelyNetworkFailure(delErr)) {
          markOfflineUnavailable();
          return;
        }
        error = delErr.message;
        return;
      }
      await load();
    } catch (e) {
      if (isLikelyNetworkFailure(e)) {
        markOfflineUnavailable();
        return;
      }
      error = networkFailureMessage(e, t('commentsOfflineHint'));
    } finally {
      busy = false;
    }
  }

  function canDelete(authorId: string): boolean {
    if (readOnly || offlineHint || isAppOffline()) return false;
    return userId === authorId || (!shareToken && isNodeOwner);
  }

  function formatWhen(iso: string): string {
    return new Date(iso).toLocaleString('ru-RU', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
</script>

<section class="flex flex-col gap-3 {className}">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <h3 class="text-sm font-medium text-text">{t('comments')}</h3>
    {#if !composeBlocked && !shareToken && isNodeOwner && comments.length > 0}
      <Button
        variant="ghost"
        class="px-2! py-0.5! text-xs text-danger-text"
        disabled={busy}
        onclick={() => void removeAll()}
      >
        {t('commentsDeleteAll')}
      </Button>
    {/if}
  </div>

  {#if error}
    <p class="text-sm text-danger-text">{error}</p>
  {:else if offlineHint || isAppOffline()}
    <p class="text-sm text-text-muted">{t('commentsOfflineHint')}</p>
  {:else if comments.length === 0}
    <p class="text-sm text-text-muted">{t('commentsEmpty')}</p>
  {:else}
    <ul class="flex flex-col gap-3">
      {#each comments as c (c.id)}
        <li class="rounded-[8px] border border-border-soft bg-bg-soft px-3 py-2">
          <div class="mb-1 flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-baseline gap-2">
              <span class="text-xs font-medium text-text">{c.author_name}</span>
              <time class="text-xs text-text-soft" datetime={c.created_at}>
                {formatWhen(c.created_at)}
              </time>
            </div>
            {#if canDelete(c.author_id)}
              <Button
                variant="ghost"
                class="px-2! py-0.5! text-xs text-danger-text"
                disabled={busy}
                onclick={() => remove(c.id)}
              >
                {t('commentsDelete')}
              </Button>
            {/if}
          </div>
          <p class="whitespace-pre-wrap text-sm text-text">{c.body}</p>
        </li>
      {/each}
    </ul>
  {/if}

  {#if readOnly && shareToken && !offlineHint && !isAppOffline()}
    <p class="text-sm text-text-muted">
      <a class="text-brand underline-offset-2 hover:underline" href="/login">{t('login')}</a>
      — {t('commentsLoginHint')}
    </p>
  {:else if !composeBlocked}
    <div class="flex flex-col gap-2">
      <textarea
        bind:value={draft}
        rows="2"
        class="min-h-18 w-full resize-y rounded-[8px] border border-border bg-bg px-3.5 py-2.5 text-[15px] text-text placeholder:text-text-faint focus:border-border-focus focus:outline-none focus:ring-2 focus:ring-border-focus focus:ring-offset-2"
        placeholder={t('commentsPlaceholder')}
        disabled={busy}
        onkeydown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void submit();
          }
        }}></textarea>
      <div class="flex justify-end">
        <Button disabled={busy || !draft.trim()} onclick={() => void submit()}>
          {t('commentsAdd')}
        </Button>
      </div>
    </div>
  {/if}
</section>
