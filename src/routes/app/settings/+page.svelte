<script lang="ts">
  import { onMount } from 'svelte';
  import type { Factor } from '@supabase/supabase-js';
  import {
    Copy,
    KeyRound,
    Laptop,
    Mail,
    Monitor,
    Shield,
    Smartphone,
    Trash2,
    User,
  } from '@lucide/svelte';
  import { mfaErrorMessage } from '$lib/db/mfa-errors';
  import { resetAllLocalAppData } from '$lib/db/reset-local';
  import { supabase } from '$lib/db/supabase';
  import { isTauri } from '$lib/platform';
  import ConnectionSettingsForm from '$lib/components/settings/ConnectionSettingsForm.svelte';
  import {
    listDeviceSessions,
    reconcileDeviceSessions,
    revokeDeviceSession,
    revokeOtherDeviceSessions,
    upsertDevicePresence,
    type DeviceOsFamily,
    type DeviceSessionRow,
  } from '$lib/db/device-sessions';
  import { t } from '$lib/i18n';
  import { copyToClipboard } from '$lib/ui/clipboard';
  import PageHeader from '$lib/components/ui/PageHeader.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import InlineAlert from '$lib/components/ui/InlineAlert.svelte';
  import Card from '$lib/components/ui/Card.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import ConfirmModal from '$lib/components/ui/ConfirmModal.svelte';

  type EnrollDraft = {
    factorId: string;
    qrSrc: string;
    secret: string;
  };

  type AccountInfo = {
    id: string;
    email: string;
    displayName: string;
    roleLabel: string;
  };

  let ready = $state(false);
  let signedIn = $state(false);
  let account = $state<AccountInfo | null>(null);
  let verifiedFactor = $state<Factor | null>(null);
  let enroll = $state<EnrollDraft | null>(null);
  let code = $state('');
  let error = $state('');
  let info = $state('');
  let busy = $state(false);

  let sessionsLoading = $state(false);
  let sessionsError = $state('');
  let sessions = $state<DeviceSessionRow[]>([]);
  let currentAuthSessionId = $state<string | null>(null);
  let sessionsBusy = $state(false);
  let revokeTargetId = $state<string | null>(null);
  let revokeOneOpen = $state(false);
  let revokeOthersOpen = $state(false);
  let localResetOpen = $state(false);
  let localResetBusy = $state(false);

  const hasOtherSessions = $derived(
    sessions.some((s) => s.auth_session_id !== currentAuthSessionId),
  );

  function osIcon(os: DeviceOsFamily) {
    if (os === 'android' || os === 'ios') return Smartphone;
    if (os === 'windows' || os === 'macos' || os === 'linux') return Laptop;
    return Monitor;
  }

  function formatSeenAt(iso: string, isCurrent: boolean): string {
    if (isCurrent) return t('settingsSessionsNow');
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return iso;
    try {
      return new Date(ms).toLocaleString('ru-RU', {
        dateStyle: 'short',
        timeStyle: 'short',
      });
    } catch {
      return iso;
    }
  }

  async function loadSessions() {
    sessionsError = '';
    sessionsLoading = true;
    try {
      await upsertDevicePresence({ force: true });
      await reconcileDeviceSessions();
      const listed = await listDeviceSessions();
      sessions = listed.rows;
      currentAuthSessionId = listed.currentAuthSessionId;
    } catch (e) {
      sessionsError = e instanceof Error && e.message ? e.message : t('settingsSessionsLoadFailed');
      sessions = [];
    } finally {
      sessionsLoading = false;
    }
  }

  function askRevokeOne(authSessionId: string) {
    revokeTargetId = authSessionId;
    revokeOneOpen = true;
  }

  async function confirmRevokeOne() {
    if (!revokeTargetId) return;
    sessionsBusy = true;
    sessionsError = '';
    try {
      await revokeDeviceSession(revokeTargetId);
      revokeTargetId = null;
      await loadSessions();
    } catch (e) {
      sessionsError =
        e instanceof Error && e.message ? e.message : t('settingsSessionsRevokeFailed');
    } finally {
      sessionsBusy = false;
    }
  }

  async function confirmRevokeOthers() {
    sessionsBusy = true;
    sessionsError = '';
    try {
      await revokeOtherDeviceSessions();
      await loadSessions();
    } catch (e) {
      sessionsError =
        e instanceof Error && e.message ? e.message : t('settingsSessionsRevokeOthersFailed');
    } finally {
      sessionsBusy = false;
    }
  }

  function roleLabel(role: string | undefined): string {
    const r = (role ?? 'user').trim().toLowerCase();
    if (r === 'admin') return t('roleBadgeAdmin');
    if (r === 'mod') return t('roleBadgeMod');
    return t('adminRoleUser');
  }

  function qrToSrc(qr: string): string {
    const trimmed = qr.trim();
    if (trimmed.startsWith('data:')) return trimmed;
    if (trimmed.startsWith('<svg')) {
      return `data:image/svg+xml;utf8,${encodeURIComponent(trimmed)}`;
    }
    return trimmed;
  }

  async function refreshFactors() {
    const { data, error: err } = await supabase.auth.mfa.listFactors();
    if (err) {
      error = err.message;
      verifiedFactor = null;
      return;
    }
    verifiedFactor = data.totp.find((f) => f.status === 'verified') ?? null;
  }

  async function cleanupUnverified() {
    const { data } = await supabase.auth.mfa.listFactors();
    const unverified = data?.all.filter((f) => f.status === 'unverified') ?? [];
    for (const f of unverified) {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
  }

  async function loadAccount() {
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) {
      account = null;
      return;
    }
    const { data: profile } = await supabase
      .from('profiles')
      .select('display_name, role')
      .eq('id', user.id)
      .maybeSingle();
    const metaName =
      typeof user.user_metadata?.display_name === 'string' ? user.user_metadata.display_name : '';
    const authRole =
      typeof user.app_metadata?.role === 'string' ? user.app_metadata.role : undefined;
    account = {
      id: user.id,
      email: user.email?.trim() || '—',
      displayName: profile?.display_name?.trim() || metaName.trim() || '',
      roleLabel: roleLabel(authRole ?? profile?.role),
    };
  }

  onMount(() => {
    void (async () => {
      const { data } = await supabase.auth.getSession();
      signedIn = !!data.session?.user;
      ready = true;
      if (!signedIn) return;
      await loadAccount();
      await refreshFactors();
      await loadSessions();
    })();
  });

  async function startEnroll() {
    error = '';
    info = '';
    busy = true;
    try {
      await cleanupUnverified();
      const { data, error: err } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        // Default issuer is Site URL host (e.g. 127.0.0.1:5400); colon splits the otpauth label.
        issuer: t('mfaIssuer'),
        friendlyName: t('mfaIssuer'),
      });
      if (err || !data) {
        error = err?.message?.trim() || t('mfaSetupFailed');
        return;
      }
      enroll = {
        factorId: data.id,
        qrSrc: qrToSrc(data.totp.qr_code),
        secret: data.totp.secret,
      };
      code = '';
    } finally {
      busy = false;
    }
  }

  async function cancelEnroll() {
    error = '';
    info = '';
    const factorId = enroll?.factorId;
    enroll = null;
    code = '';
    if (factorId) {
      await supabase.auth.mfa.unenroll({ factorId });
    }
  }

  async function confirmEnroll() {
    if (!enroll) return;
    error = '';
    info = '';
    const trimmed = code.trim();
    if (!trimmed) {
      error = t('mfaInvalidCode');
      return;
    }
    busy = true;
    try {
      const challenge = await supabase.auth.mfa.challenge({
        factorId: enroll.factorId,
      });
      if (challenge.error || !challenge.data) {
        error = mfaErrorMessage(challenge.error?.message);
        return;
      }
      const verify = await supabase.auth.mfa.verify({
        factorId: enroll.factorId,
        challengeId: challenge.data.id,
        code: trimmed,
      });
      if (verify.error) {
        error = mfaErrorMessage(verify.error.message);
        return;
      }
      enroll = null;
      code = '';
      await refreshFactors();
    } finally {
      busy = false;
    }
  }

  async function disableMfa() {
    if (!verifiedFactor) return;
    error = '';
    info = '';
    const trimmed = code.trim();
    if (!trimmed) {
      error = t('mfaInvalidCode');
      return;
    }
    busy = true;
    try {
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.currentLevel !== 'aal2') {
        const challenge = await supabase.auth.mfa.challenge({
          factorId: verifiedFactor.id,
        });
        if (challenge.error || !challenge.data) {
          error = mfaErrorMessage(challenge.error?.message);
          return;
        }
        const verify = await supabase.auth.mfa.verify({
          factorId: verifiedFactor.id,
          challengeId: challenge.data.id,
          code: trimmed,
        });
        if (verify.error) {
          error = mfaErrorMessage(verify.error.message);
          return;
        }
      }

      const { error: unErr } = await supabase.auth.mfa.unenroll({
        factorId: verifiedFactor.id,
      });
      if (unErr) {
        error = unErr.message?.trim() || t('mfaDisableFailed');
        return;
      }
      await supabase.auth.refreshSession();
      code = '';
      await refreshFactors();
    } finally {
      busy = false;
    }
  }

  async function copySecret() {
    if (!enroll?.secret) return;
    const ok = await copyToClipboard(enroll.secret);
    info = ok ? t('mfaSecretCopied') : '';
  }

  async function confirmLocalReset() {
    localResetBusy = true;
    try {
      await resetAllLocalAppData();
      // Hard navigate so in-memory stores die; `/` restarts connection/onboarding.
      location.href = '/';
    } finally {
      localResetBusy = false;
    }
  }
</script>

<section class="mx-auto max-w-2xl space-y-6">
  <PageHeader title={t('settings')} description={t('settingsHint')} />

  {#if !ready}
    <p class="text-sm text-text-muted">…</p>
  {:else}
    {#if isTauri()}
      <Card class="space-y-4">
        <div>
          <h2 class="text-base font-medium text-text">{t('connectionSettingsTitle')}</h2>
          <p class="mt-1 text-sm leading-relaxed text-text-muted">
            {t('connectionSettingsHint')}
          </p>
        </div>
        <ConnectionSettingsForm />
      </Card>

      <Card class="space-y-4">
        <div>
          <h2 class="text-base font-medium text-text">{t('settingsLocalDataTitle')}</h2>
          <p class="mt-1 text-sm leading-relaxed text-text-muted">
            {t('settingsLocalDataHint')}
          </p>
        </div>
        <Button variant="danger" disabled={localResetBusy} onclick={() => (localResetOpen = true)}>
          <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
          {t('settingsLocalDataReset')}
        </Button>
      </Card>

      <ConfirmModal
        bind:open={localResetOpen}
        title={t('settingsLocalDataConfirmTitle')}
        body={t('settingsLocalDataConfirmBody')}
        confirmLabel={t('settingsLocalDataConfirm')}
        busy={localResetBusy}
        onconfirm={confirmLocalReset}
      />
    {/if}

    {#if !signedIn}
      <InlineAlert tone="muted">{t('settingsSignInRequired')}</InlineAlert>
      <Button href="/login">{t('login')}</Button>
    {:else}
      {#if account}
        <Card class="space-y-4">
          <div>
            <h2 class="text-base font-medium text-text">
              {t('settingsAccountTitle')}
            </h2>
            <p class="mt-1 text-sm leading-relaxed text-text-muted">
              {t('settingsAccountHint')}
            </p>
          </div>
          <dl class="space-y-3 text-sm">
            <div class="flex items-start gap-3">
              <span
                class="inline-flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-border bg-bg-soft text-text-muted"
                aria-hidden="true"
              >
                <Mail size={16} strokeWidth={1.75} />
              </span>
              <div class="flex min-w-0 flex-1 flex-col gap-1">
                <dt class="text-text-muted">{t('settingsAccountEmail')}</dt>
                <dd>
                  <button
                    type="button"
                    class="inline-flex max-w-full cursor-pointer items-start gap-1.5 text-left text-text hover:underline"
                    aria-label={`${t('copyValue')}: ${account.email}`}
                    onclick={() => void copyToClipboard(account?.email ?? '')}
                  >
                    <span class="min-w-0 break-all">{account.email}</span>
                    <Copy
                      size={14}
                      strokeWidth={1.75}
                      class="mt-0.5 shrink-0 text-text-muted"
                      aria-hidden="true"
                    />
                  </button>
                </dd>
              </div>
            </div>
            <div class="flex items-start gap-3">
              <span
                class="inline-flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-border bg-bg-soft text-text-muted"
                aria-hidden="true"
              >
                <User size={16} strokeWidth={1.75} />
              </span>
              <div class="flex min-w-0 flex-1 flex-col gap-1">
                <dt class="text-text-muted">{t('settingsAccountName')}</dt>
                <dd>
                  {#if account.displayName}
                    <button
                      type="button"
                      class="inline-flex max-w-full cursor-pointer items-start gap-1.5 text-left text-text hover:underline"
                      aria-label={`${t('copyValue')}: ${account.displayName}`}
                      onclick={() => void copyToClipboard(account?.displayName ?? '')}
                    >
                      <span class="min-w-0 break-all">{account.displayName}</span>
                      <Copy
                        size={14}
                        strokeWidth={1.75}
                        class="mt-0.5 shrink-0 text-text-muted"
                        aria-hidden="true"
                      />
                    </button>
                  {:else}
                    <span class="text-text-muted">{t('settingsAccountNameEmpty')}</span>
                  {/if}
                </dd>
              </div>
            </div>
            <div class="flex items-start gap-3">
              <span
                class="inline-flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-border bg-bg-soft text-text-muted"
                aria-hidden="true"
              >
                <KeyRound size={16} strokeWidth={1.75} />
              </span>
              <div class="flex min-w-0 flex-1 flex-col gap-1">
                <dt class="text-text-muted">{t('settingsAccountId')}</dt>
                <dd>
                  <button
                    type="button"
                    class="inline-flex max-w-full cursor-pointer items-start gap-1.5 text-left font-mono text-xs text-text hover:underline"
                    title={account.id}
                    aria-label={`${t('copyValue')}: ${account.id}`}
                    onclick={() => void copyToClipboard(account?.id ?? '')}
                  >
                    <span class="min-w-0 break-all">{account.id}</span>
                    <Copy
                      size={14}
                      strokeWidth={1.75}
                      class="mt-0.5 shrink-0 text-text-muted"
                      aria-hidden="true"
                    />
                  </button>
                </dd>
              </div>
            </div>
            <div class="flex items-start gap-3">
              <span
                class="inline-flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-border bg-bg-soft text-text-muted"
                aria-hidden="true"
              >
                <Shield size={16} strokeWidth={1.75} />
              </span>
              <div class="flex min-w-0 flex-1 flex-col gap-1">
                <dt class="text-text-muted">{t('settingsAccountRole')}</dt>
                <dd class="text-text">{account.roleLabel}</dd>
              </div>
            </div>
          </dl>
        </Card>
      {/if}

      <Card class="space-y-4">
        <div>
          <h2 class="text-base font-medium text-text">{t('mfaSectionTitle')}</h2>
          <p class="mt-1 text-sm leading-relaxed text-text-muted">
            {t('mfaSectionHint')}
          </p>
        </div>

        {#if error}
          <InlineAlert>{error}</InlineAlert>
        {/if}
        {#if info}
          <InlineAlert tone="muted">{info}</InlineAlert>
        {/if}

        {#if verifiedFactor && !enroll}
          <p class="text-sm text-text">{t('mfaEnabled')}</p>
          <label class="flex flex-col gap-1 text-sm">
            <span>{t('mfaCode')}</span>
            <Input
              bind:value={code}
              inputmode="numeric"
              autocomplete="one-time-code"
              placeholder="000000"
            />
          </label>
          <Button variant="danger" disabled={busy} onclick={() => void disableMfa()}>
            {t('mfaDisable')}
          </Button>
        {:else if enroll}
          <div class="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <img
              src={enroll.qrSrc}
              alt={t('mfaQrAlt')}
              class="h-60 w-60 rounded-[8px] border border-border bg-white p-2"
            />
            <div class="flex min-w-0 flex-1 flex-col gap-2">
              <p class="text-sm font-medium text-text">{t('mfaSecretLabel')}</p>
              <code
                class="break-all rounded-[8px] border border-border bg-bg-soft px-3 py-2 font-mono text-xs text-text"
              >
                {enroll.secret}
              </code>
              <Button variant="secondary" type="button" onclick={() => void copySecret()}>
                {t('mfaCopySecret')}
              </Button>
            </div>
          </div>
          <label class="flex flex-col gap-1 text-sm">
            <span>{t('mfaCode')}</span>
            <Input
              bind:value={code}
              inputmode="numeric"
              autocomplete="one-time-code"
              placeholder="000000"
            />
          </label>
          <div class="flex flex-wrap gap-2">
            <Button disabled={busy} onclick={() => void confirmEnroll()}>
              {t('mfaConfirmEnable')}
            </Button>
            <Button variant="ghost" disabled={busy} onclick={() => void cancelEnroll()}>
              {t('mfaCancelSetup')}
            </Button>
          </div>
        {:else}
          <p class="text-sm text-text-muted">{t('mfaDisabled')}</p>
          <Button disabled={busy} onclick={() => void startEnroll()}>{t('mfaStartSetup')}</Button>
        {/if}
      </Card>

      <Card class="space-y-4">
        <div>
          <h2 class="text-base font-medium text-text">{t('settingsSessionsTitle')}</h2>
          <p class="mt-1 text-sm leading-relaxed text-text-muted">
            {t('settingsSessionsHint')}
          </p>
        </div>

        {#if sessionsError}
          <InlineAlert>{sessionsError}</InlineAlert>
        {/if}

        {#if sessionsLoading}
          <p class="text-sm text-text-muted">{t('settingsSessionsLoading')}</p>
        {:else if sessions.length === 0}
          <p class="text-sm text-text-muted">{t('settingsSessionsEmpty')}</p>
        {:else}
          <ul class="divide-y divide-border rounded-[8px] border border-border">
            {#each sessions as row (row.id)}
              {@const isCurrent = row.auth_session_id === currentAuthSessionId}
              {@const Icon = osIcon(row.os_family)}
              <li class="flex items-start gap-3 px-3 py-3">
                <span
                  class="inline-flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-border bg-bg-soft text-text-muted"
                  aria-hidden="true"
                >
                  <Icon size={16} strokeWidth={1.75} />
                </span>
                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <p class="text-sm font-medium text-text">{row.label}</p>
                    {#if isCurrent}
                      <Badge variant="brand">{t('settingsSessionsCurrent')}</Badge>
                    {/if}
                  </div>
                  <p class="text-xs text-text-muted">
                    {formatSeenAt(row.last_seen_at, isCurrent)}
                  </p>
                </div>
                {#if !isCurrent}
                  <Button
                    variant="danger"
                    class="shrink-0"
                    disabled={sessionsBusy}
                    onclick={() => askRevokeOne(row.auth_session_id)}
                  >
                    {t('settingsSessionsRevoke')}
                  </Button>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}

        <Button
          variant="secondary"
          disabled={sessionsBusy || sessionsLoading || !hasOtherSessions}
          onclick={() => {
            revokeOthersOpen = true;
          }}
        >
          {t('settingsSessionsRevokeOthers')}
        </Button>
      </Card>

      <ConfirmModal
        bind:open={revokeOneOpen}
        title={t('settingsSessionsRevokeTitle')}
        body={t('settingsSessionsRevokeBody')}
        confirmLabel={t('settingsSessionsConfirmRevoke')}
        busy={sessionsBusy}
        onconfirm={() => confirmRevokeOne()}
        oncancel={() => {
          revokeTargetId = null;
        }}
      />
      <ConfirmModal
        bind:open={revokeOthersOpen}
        title={t('settingsSessionsRevokeOthersTitle')}
        body={t('settingsSessionsRevokeOthersBody')}
        confirmLabel={t('settingsSessionsConfirmRevokeOthers')}
        busy={sessionsBusy}
        onconfirm={() => confirmRevokeOthers()}
      />
    {/if}
  {/if}
</section>
