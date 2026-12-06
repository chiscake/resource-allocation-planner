<script lang="ts">
  import { browser } from '$app/environment';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { ArrowLeft } from '@lucide/svelte';
  import ConnectionSettingsForm from '$lib/components/settings/ConnectionSettingsForm.svelte';
  import AppIcon from '$lib/components/ui/AppIcon.svelte';
  import { completeConnectionIntro, isOnboardingDone, isTauri } from '$lib/platform';
  import { t } from '$lib/i18n';

  onMount(() => {
    if (!browser) return;
    if (!isTauri()) {
      void goto('/', { replaceState: true });
    }
  });

  function goBack() {
    if (!browser) return;
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    if (!isOnboardingDone()) {
      void goto('/onboarding', { replaceState: true });
      return;
    }
    void goto('/app', { replaceState: true });
  }

  function afterLeave() {
    completeConnectionIntro();
    if (!isOnboardingDone()) {
      void goto('/onboarding', { replaceState: true });
      return;
    }
    void goto('/login', { replaceState: true });
  }

  function onSkip() {
    afterLeave();
  }

  async function onAfterSave() {
    afterLeave();
  }
</script>

<div class="flex min-h-screen flex-col">
  <header
    class="relative z-40 flex h-14 shrink-0 items-center gap-3 bg-bg"
    style="padding-inline: var(--chrome-pad-x)"
  >
    <button
      type="button"
      class="inline-flex shrink-0 items-center justify-center rounded-md text-text hover:bg-surface"
      style="width: var(--chrome-control-size); height: var(--chrome-control-size)"
      aria-label={t('back')}
      onclick={goBack}
    >
      <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
    </button>
  </header>

  <main class="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-6 p-6 sm:p-8">
    <header class="flex items-start gap-4">
      <AppIcon size={56} class="shadow-sm" />
      <div class="min-w-0">
        <p class="text-sm font-medium tracking-wide text-text-soft uppercase">
          {t('desktopEdition')}
        </p>
        <h1 class="mt-1 text-2xl font-medium tracking-tight text-text-strong">
          {t('connectionTitle')}
        </h1>
        <p class="mt-2 text-sm leading-relaxed text-text-muted">{t('connectionHint')}</p>
      </div>
    </header>

    <ConnectionSettingsForm showSkip {onSkip} {onAfterSave} />
  </main>
</div>
