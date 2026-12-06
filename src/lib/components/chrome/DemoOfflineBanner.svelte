<script lang="ts">
  import { DEMO_ACCOUNT_EMAIL, DEMO_ACCOUNT_PASSWORD } from '$lib/demo/account';
  import { clearDemoOfflineSession } from '$lib/db/demo-session';
  import { supabase } from '$lib/db/supabase';
  import { t } from '$lib/i18n';
  import Button from '$lib/components/ui/Button.svelte';
  import InlineAlert from '$lib/components/ui/InlineAlert.svelte';
  import { toast } from 'svelte-sonner';

  let {
    onOnlineAuth,
  }: {
    /** Called after a successful online sign-in (local IDB kept). */
    onOnlineAuth?: () => void | Promise<void>;
  } = $props();

  let busy = $state(false);

  async function retryOnline() {
    if (busy) return;
    busy = true;
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: DEMO_ACCOUNT_EMAIL,
        password: DEMO_ACCOUNT_PASSWORD,
      });
      if (error || !data.user) {
        toast.error(t('demoOfflineRetryFailed'));
        return;
      }
      clearDemoOfflineSession();
      toast.success(t('demoOfflineRetryOk'));
      await onOnlineAuth?.();
    } finally {
      busy = false;
    }
  }
</script>

<div
  class="border-b border-border-soft bg-warning-bg px-4 py-2"
  style="padding-inline: var(--chrome-pad-x)"
>
  <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
    <InlineAlert tone="warning" class="min-w-0 flex-1 border-0 bg-transparent p-0!">
      {t('demoOfflineBanner')}
    </InlineAlert>
    <Button variant="secondary" class="shrink-0" disabled={busy} onclick={() => void retryOnline()}>
      {busy ? t('demoOfflineRetryBusy') : t('demoOfflineRetry')}
    </Button>
  </div>
</div>
