<script lang="ts">
  import { Menu, Bell, LogOut, LogIn, Settings } from '@lucide/svelte';
  import { page } from '$app/state';
  import { DEMO_ACCOUNT_EMAIL, DEMO_ACCOUNT_PASSWORD } from '$lib/demo/account';
  import { clearDemoOfflineSession, isDemoOfflineSession } from '$lib/db/demo-session';
  import { isAppOffline, refreshConnectivityProbe } from '$lib/connectivity.svelte';
  import { supabase } from '$lib/db/supabase';
  import { t } from '$lib/i18n';
  import { isTauri } from '$lib/platform';
  import Badge from '$lib/components/ui/Badge.svelte';
  import AppIcon from '$lib/components/ui/AppIcon.svelte';
  import { chrome, toggleNav, openNotifications } from '$lib/chrome/chrome.svelte';
  import { toast } from 'svelte-sonner';

  let {
    userEmail = '',
    userDisplayName = '',
    userRole = null,
    demoOffline = false,
    onLogout,
    onDemoOnlineAuth,
  }: {
    userEmail?: string;
    userDisplayName?: string;
    userRole?: 'admin' | 'mod' | 'user' | null;
    demoOffline?: boolean;
    onLogout?: () => void;
    /** After successful online Auth from the offline-demo badge. */
    onDemoOnlineAuth?: () => void | Promise<void>;
  } = $props();

  let demoRetryBusy = $state(false);

  const unreadLabel = $derived(
    chrome.unread > 99 ? '99+' : chrome.unread > 0 ? String(chrome.unread) : '',
  );

  const navExpanded = $derived(chrome.isMobile ? chrome.mobileNavOpen : !chrome.navCollapsed);

  const navAriaLabel = $derived(
    chrome.isMobile
      ? chrome.mobileNavOpen
        ? t('closeNav')
        : t('openNav')
      : chrome.navCollapsed
        ? t('expandNav')
        : t('collapseNav'),
  );

  const listBack = $derived.by(() => {
    const routeId = page.route.id;
    if (routeId === '/app/task/[id]') {
      return { href: '/app/tasks', label: t('allTasks') };
    }
    if (routeId === '/app/templates/[id]') {
      return { href: '/app/templates', label: t('allTemplates') };
    }
    if (routeId === '/share/[token]' && userEmail) {
      return { href: '/app/tasks', label: t('allTasks') };
    }
    return null;
  });

  async function retryDemoOnline() {
    if (demoRetryBusy) return;
    demoRetryBusy = true;
    try {
      if (!isDemoOfflineSession()) {
        await refreshConnectivityProbe();
        if (isAppOffline()) toast.error(t('demoOfflineRetryFailed'));
        else toast.success(t('demoOfflineReconnected'));
        return;
      }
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
      await onDemoOnlineAuth?.();
    } finally {
      demoRetryBusy = false;
    }
  }
</script>

<header
  class="relative z-40 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-bg"
  style="padding-inline: var(--chrome-pad-x)"
>
  <button
    type="button"
    class="inline-flex shrink-0 items-center justify-center rounded-md text-text hover:bg-surface"
    style="width: var(--chrome-control-size); height: var(--chrome-control-size)"
    aria-label={navAriaLabel}
    aria-expanded={navExpanded}
    aria-controls="app-sidebar"
    onclick={toggleNav}
  >
    <Menu size={20} strokeWidth={1.75} aria-hidden="true" />
  </button>

  <a
    href="/app"
    class="inline-flex min-w-0 items-center gap-1 truncate rounded-md px-1 py-1.5 text-sm font-medium text-text hover:bg-surface md:gap-2 md:px-1.5"
    aria-label={t('appTitle')}
  >
    <AppIcon size={28} />
    <span class="hidden min-w-0 truncate md:inline">{t('appTitle')}</span>
  </a>

  {#if listBack}
    <a
      href={listBack.href}
      class="truncate rounded-md px-2 py-1.5 text-sm font-medium text-text-muted hover:bg-surface hover:text-text"
    >
      {listBack.label}
    </a>
  {/if}

  <div class="ml-auto flex items-center gap-1">
    {#if demoOffline}
      <button
        type="button"
        class="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        title={t('demoOfflineBadgeTitle')}
        aria-label={t('demoOfflineBadgeTitle')}
        disabled={demoRetryBusy}
        onclick={() => void retryDemoOnline()}
      >
        <Badge variant="warning" class={demoRetryBusy ? 'opacity-70' : ''}>
          {demoRetryBusy ? t('demoOfflineRetryBusy') : t('demoOfflineBadge')}
        </Badge>
      </button>
    {/if}

    <button
      id="chrome-notifications-trigger"
      type="button"
      class="relative inline-flex items-center justify-center rounded-md text-text hover:bg-surface"
      style="width: var(--chrome-control-size); height: var(--chrome-control-size)"
      aria-label={t('openNotifications')}
      aria-expanded={chrome.notificationsOpen}
      aria-haspopup="dialog"
      onclick={openNotifications}
    >
      <Bell size={20} strokeWidth={1.75} aria-hidden="true" />
      {#if chrome.unread > 0}
        <span
          class="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] leading-none font-medium text-white"
        >
          {unreadLabel}
        </span>
      {/if}
    </button>

    {#if userEmail}
      <div
        class="hidden min-w-0 max-w-72 items-baseline gap-2 truncate px-2 text-sm sm:flex"
        title={userDisplayName ? `${userDisplayName} · ${userEmail}` : userEmail}
      >
        {#if userDisplayName}
          <span class="shrink-0 font-medium text-text">{userDisplayName}</span>
          <span class="min-w-0 truncate text-text-muted">{userEmail}</span>
        {:else}
          <span class="min-w-0 truncate text-text-muted">{userEmail}</span>
        {/if}
      </div>
      {#if userRole === 'admin'}
        <Badge variant="brand" class="hidden sm:inline-flex">{t('roleBadgeAdmin')}</Badge>
      {:else if userRole === 'mod'}
        <Badge variant="info" class="hidden sm:inline-flex">{t('roleBadgeMod')}</Badge>
      {/if}
    {/if}

    {#if userEmail || isTauri()}
      <a
        href="/app/settings"
        class="inline-flex items-center justify-center rounded-md text-text hover:bg-surface"
        style="width: var(--chrome-control-size); height: var(--chrome-control-size)"
        aria-label={t('settings')}
      >
        <Settings size={20} strokeWidth={1.75} aria-hidden="true" />
      </a>
    {/if}

    {#if userEmail}
      <button
        type="button"
        class="inline-flex items-center justify-center rounded-md text-text hover:bg-surface"
        style="width: var(--chrome-control-size); height: var(--chrome-control-size)"
        aria-label={t('logout')}
        onclick={() => onLogout?.()}
      >
        <LogOut size={20} strokeWidth={1.75} aria-hidden="true" />
      </button>
    {:else}
      <a
        href="/login"
        class="inline-flex items-center justify-center rounded-md text-text hover:bg-surface"
        style="width: var(--chrome-control-size); height: var(--chrome-control-size)"
        aria-label={t('login')}
      >
        <LogIn size={20} strokeWidth={1.75} aria-hidden="true" />
      </a>
    {/if}
  </div>
</header>
