<script lang="ts">
  import { browser } from '$app/environment';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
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

<main class="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-6 p-6 sm:p-8">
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
