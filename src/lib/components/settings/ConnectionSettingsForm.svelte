<script lang="ts">
  import { applyResetConnection, applySavedConnection } from '$lib/runtime-config/apply';
  import {
    getRuntimeConfig,
    normalizeUrl,
    validateConnectionConfig,
    wipeKindForChange,
    type RuntimeConnectionConfig,
  } from '$lib/runtime-config';
  import { probeSupabasePublishableKey, DEFAULT_NETWORK_TIMEOUT_MS } from '$lib/online';
  import { t } from '$lib/i18n';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import InlineAlert from '$lib/components/ui/InlineAlert.svelte';
  import ConfirmModal from '$lib/components/ui/ConfirmModal.svelte';

  let {
    showSkip = false,
    onAfterSave,
    onSkip,
  }: {
    showSkip?: boolean;
    onAfterSave?: (cfg: RuntimeConnectionConfig) => void | Promise<void>;
    onSkip?: () => void;
  } = $props();

  const initial = getRuntimeConfig();
  let url = $state(initial.supabaseUrl);
  let key = $state(initial.publishableKey);
  let busy = $state(false);
  let testing = $state(false);
  let error = $state('');
  let info = $state('');
  let confirmOpen = $state(false);
  let pendingAction = $state<'save' | 'reset' | null>(null);

  const draft = $derived<RuntimeConnectionConfig>({
    supabaseUrl: normalizeUrl(url),
    publishableKey: key.trim(),
  });
  const emptyKey = $derived(draft.publishableKey.length === 0);

  function validationMessage(code: string | null): string {
    if (!code) return '';
    if (code === 'key_sb_secret' || code === 'key_service_role') return t('connectionSecretKey');
    return t('connectionInvalidUrl');
  }

  async function runTest() {
    error = '';
    info = '';
    const verr = validateConnectionConfig(draft);
    if (verr && verr !== 'url_empty') {
      // allow empty key for test of URL reachability
      if (verr.startsWith('url')) {
        error = validationMessage(verr);
        return;
      }
      if (verr === 'key_sb_secret' || verr === 'key_service_role') {
        error = validationMessage(verr);
        return;
      }
    }
    if (!draft.supabaseUrl) {
      error = t('connectionInvalidUrl');
      return;
    }
    testing = true;
    try {
      if (!draft.publishableKey) {
        error = t('connectionKeyEmptyWarn');
        return;
      }
      const result = await probeSupabasePublishableKey(draft.supabaseUrl, draft.publishableKey, {
        timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
      });
      if (result === 'ok') info = t('connectionTestOk');
      else if (result === 'invalid_key') error = t('connectionTestInvalidKey');
      else error = t('connectionTestFail');
    } finally {
      testing = false;
    }
  }

  function requestSave() {
    error = '';
    info = '';
    const verr = validateConnectionConfig(draft);
    if (verr) {
      error = validationMessage(verr);
      return;
    }
    const kind = wipeKindForChange(getRuntimeConfig(), draft);
    if (kind === 'none') {
      void doSave();
      return;
    }
    pendingAction = 'save';
    confirmOpen = true;
  }

  function requestReset() {
    error = '';
    info = '';
    pendingAction = 'reset';
    confirmOpen = true;
  }

  async function doSave() {
    busy = true;
    error = '';
    try {
      const saved = await applySavedConnection(draft);
      url = saved.supabaseUrl;
      key = saved.publishableKey;
      info = t('connectionSaved');
      await onAfterSave?.(saved);
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      error = validationMessage(msg) || t('connectionTestFail');
    } finally {
      busy = false;
      pendingAction = null;
    }
  }

  async function doReset() {
    busy = true;
    error = '';
    try {
      const saved = await applyResetConnection();
      url = saved.supabaseUrl;
      key = saved.publishableKey;
      info = t('connectionResetDone');
      await onAfterSave?.(saved);
    } catch {
      error = t('connectionTestFail');
    } finally {
      busy = false;
      pendingAction = null;
    }
  }

  async function onConfirm() {
    if (pendingAction === 'reset') await doReset();
    else await doSave();
  }

  const wipeIsUrl = $derived(
    wipeKindForChange(getRuntimeConfig(), draft) === 'sign_out_and_clear_idb' ||
      pendingAction === 'reset',
  );
</script>

<div class="flex flex-col gap-4">
  <label class="flex flex-col gap-1.5">
    <span class="text-sm font-medium text-text">{t('connectionUrlLabel')}</span>
    <Input bind:value={url} type="url" autocomplete="off" spellcheck={false} />
  </label>

  <label class="flex flex-col gap-1.5">
    <span class="text-sm font-medium text-text">{t('connectionKeyLabel')}</span>
    <Input bind:value={key} type="text" autocomplete="off" spellcheck={false} />
  </label>

  {#if emptyKey}
    <InlineAlert tone="warning">{t('connectionKeyEmptyWarn')}</InlineAlert>
  {/if}
  {#if error}
    <InlineAlert tone="danger">{error}</InlineAlert>
  {/if}
  {#if info}
    <InlineAlert tone="muted">{info}</InlineAlert>
  {/if}

  <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
    <Button variant="secondary" disabled={busy || testing} onclick={() => void runTest()}>
      {t('connectionTest')}
    </Button>
    <Button disabled={busy || testing} onclick={requestSave}>
      {t('connectionSave')}
    </Button>
    <Button variant="secondary" disabled={busy || testing} onclick={requestReset}>
      {t('connectionReset')}
    </Button>
    {#if showSkip && onSkip}
      <Button variant="ghost" disabled={busy || testing} onclick={onSkip}>
        {t('connectionSkip')}
      </Button>
    {/if}
  </div>
</div>

<ConfirmModal
  bind:open={confirmOpen}
  title={wipeIsUrl ? t('connectionWipeTitle') : t('connectionWipeKeyTitle')}
  body={wipeIsUrl ? t('connectionWipeBody') : t('connectionWipeKeyBody')}
  confirmLabel={t('connectionWipeConfirm')}
  confirmVariant="danger"
  {busy}
  onconfirm={onConfirm}
  oncancel={() => {
    pendingAction = null;
  }}
/>
