<script lang="ts">
  import { Menu, Bell, LogOut, LogIn, Settings, Wifi, WifiOff, WifiHigh } from '@lucide/svelte';
  import { page } from '$app/state';
  import { t } from '$lib/i18n';
  import Badge from '$lib/components/ui/Badge.svelte';
  import AppIcon from '$lib/components/ui/AppIcon.svelte';
  import { chrome, toggleNav, openNotifications } from '$lib/chrome/chrome.svelte';
  import { connectivity, statusAggregate, siteStatusLabelKey } from '$lib/connectivity.svelte';
  import { isTauri } from '$lib/platform';

  let {
    userEmail = '',
    userDisplayName = '',
    userRole = null,
    onLogout,
  }: {
    userEmail?: string;
    userDisplayName?: string;
    userRole?: 'admin' | 'mod' | 'user' | null;
    onLogout?: () => void;
  } = $props();

  let statusOpen = $state(false);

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

  const aggregate = $derived(statusAggregate());

  const badgeLabel = $derived(
    aggregate === 'ok'
      ? t('statusBadgeOk')
      : aggregate === 'partial'
        ? t('statusBadgePartial')
        : aggregate === 'down'
          ? t('statusBadgeDown')
          : t('statusUnknown'),
  );

  function lineState(v: boolean | null): string {
    if (v === null) return t('statusUnknown');
    return v ? t('statusUp') : t('statusDown');
  }

  function toggleStatus(e: MouseEvent) {
    e.stopPropagation();
    statusOpen = !statusOpen;
  }

  function onDocClick() {
    statusOpen = false;
  }
</script>

<svelte:document onclick={onDocClick} />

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
    <div class="relative">
      <button
        type="button"
        class="inline-flex items-center gap-1 rounded-md px-2 text-xs font-medium hover:bg-surface
          {aggregate === 'ok'
          ? 'text-text-muted'
          : aggregate === 'partial'
            ? 'text-warning-text'
            : aggregate === 'down'
              ? 'text-danger-text'
              : 'text-text-muted'}"
        style="height: var(--chrome-control-size)"
        title={t('statusBadgeTitle')}
        aria-label={t('statusBadgeTitle')}
        aria-expanded={statusOpen}
        aria-haspopup="dialog"
        onclick={toggleStatus}
      >
        {#if aggregate === 'ok'}
          <Wifi size={16} strokeWidth={1.75} aria-hidden="true" />
        {:else if aggregate === 'partial'}
          <WifiHigh size={16} strokeWidth={1.75} aria-hidden="true" />
        {:else}
          <WifiOff size={16} strokeWidth={1.75} aria-hidden="true" />
        {/if}
        <span class="hidden sm:inline">{badgeLabel}</span>
      </button>
      {#if statusOpen}
        <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
        <div
          class="absolute top-full right-0 z-50 mt-1 w-64 rounded-[8px] border border-border bg-bg p-3 shadow-sm"
          role="dialog"
          tabindex="-1"
          aria-label={t('statusBadgeTitle')}
          onclick={(e) => e.stopPropagation()}
        >
          <ul class="flex flex-col gap-2 text-sm text-text">
            <li class="flex items-center justify-between gap-2">
              <span class="text-text-muted">{t('statusLineApi')}</span>
              <span>{lineState(connectivity.apiReachable)}</span>
            </li>
            <li class="flex items-center justify-between gap-2">
              <span class="text-text-muted">{t('statusLineEdge')}</span>
              <span>{lineState(connectivity.edgeReachable)}</span>
            </li>
            {#if !isTauri()}
              <li class="flex items-center justify-between gap-2">
                <span class="text-text-muted">{t(siteStatusLabelKey())}</span>
                <span>{lineState(connectivity.siteReachable)}</span>
              </li>
            {/if}
          </ul>
          {#if isTauri()}
            <a
              href="/connection"
              class="mt-3 block text-sm font-medium text-brand hover:underline"
              onclick={() => {
                statusOpen = false;
              }}
            >
              {t('connectionOpenLink')}
            </a>
          {/if}
        </div>
      {/if}
    </div>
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
      <a
        href="/app/settings"
        class="inline-flex items-center justify-center rounded-md text-text hover:bg-surface"
        style="width: var(--chrome-control-size); height: var(--chrome-control-size)"
        aria-label={t('settings')}
      >
        <Settings size={20} strokeWidth={1.75} aria-hidden="true" />
      </a>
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
