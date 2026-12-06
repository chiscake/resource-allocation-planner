import { isDemoOfflineSession } from '$lib/db/demo-session';
import { getRuntimeConfig } from '$lib/runtime-config';
import { isTauri } from '$lib/platform';
import {
  isOnline,
  probeSupabase,
  probeSupabaseEdge,
  probeOrigin,
  isLocalWebOrigin,
  DEFAULT_NETWORK_TIMEOUT_MS,
} from '$lib/online';

export type ProbeTriState = boolean | null;

/** Shared connectivity for header chip and offline list fallbacks. */
export const connectivity = $state({
  /** `navigator.onLine` (OS-level). */
  browserOnline: true,
  /**
   * Last Supabase API (`/rest/v1`) probe.
   * `null` = not probed yet; `false` = unreachable (show offline chip).
   */
  apiReachable: null as ProbeTriState,
  /** Supabase Edge (`/functions/v1`). */
  edgeReachable: null as ProbeTriState,
  /**
   * Web shell origin (Vercel / local). Always `null` under Tauri.
   */
  siteReachable: null as ProbeTriState,
  probing: false,
});

/** True when the app should treat the backend as unavailable. */
export function isAppOffline(): boolean {
  // Offline demo Auth has no JWT — force local data paths even if the network is up.
  if (isDemoOfflineSession()) return true;
  if (!connectivity.browserOnline) return true;
  if (connectivity.apiReachable === false) return true;
  return false;
}

/** Inverse of isAppOffline — unknown probe still allows attempts. */
export function isAppOnline(): boolean {
  return !isAppOffline();
}

export type StatusAggregate = 'ok' | 'partial' | 'down' | 'unknown';

export function statusAggregate(): StatusAggregate {
  if (!connectivity.browserOnline) return 'down';
  const checks: ProbeTriState[] = [connectivity.apiReachable, connectivity.edgeReachable];
  if (!isTauri()) checks.push(connectivity.siteReachable);
  if (checks.every((c) => c === null)) return 'unknown';
  const known = checks.filter((c): c is boolean => c !== null);
  if (known.length === 0) return 'unknown';
  if (known.every((c) => c)) return 'ok';
  if (known.every((c) => !c)) return 'down';
  return 'partial';
}

export function siteStatusLabelKey(): 'statusLineVercel' | 'statusLineLocalSite' {
  if (typeof window === 'undefined') return 'statusLineVercel';
  return isLocalWebOrigin(window.location.hostname) ? 'statusLineLocalSite' : 'statusLineVercel';
}

let started = false;
let probeTimer: ReturnType<typeof setTimeout> | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;

const RECOVER_POLL_MS = 10_000;

function supabaseUrl(): string {
  return getRuntimeConfig().supabaseUrl.replace(/\/$/, '');
}

function anonKey(): string {
  return getRuntimeConfig().publishableKey;
}

function clearRecoverPoll() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function ensureRecoverPoll() {
  if (typeof window === 'undefined' || pollTimer) return;
  pollTimer = setInterval(() => {
    if (!connectivity.browserOnline) return;
    if (connectivity.apiReachable !== false) {
      clearRecoverPoll();
      return;
    }
    if (connectivity.probing) return;
    void refreshConnectivityProbe();
  }, RECOVER_POLL_MS);
}

export async function refreshConnectivityProbe(): Promise<boolean> {
  if (typeof window === 'undefined') return true;
  connectivity.browserOnline = isOnline();
  if (!connectivity.browserOnline) {
    connectivity.apiReachable = false;
    connectivity.edgeReachable = false;
    if (!isTauri()) connectivity.siteReachable = false;
    ensureRecoverPoll();
    return false;
  }
  connectivity.probing = true;
  try {
    const base = supabaseUrl();
    const key = anonKey();
    const apiP = probeSupabase(base, {
      timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
      anonKey: key,
    });
    const edgeP = probeSupabaseEdge(base, {
      timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
      anonKey: key,
    });
    const siteP = isTauri()
      ? Promise.resolve(null as boolean | null)
      : probeOrigin(window.location.origin, { timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS });

    const [api, edge, site] = await Promise.all([apiP, edgeP, siteP]);
    connectivity.apiReachable = api;
    connectivity.edgeReachable = edge;
    connectivity.siteReachable = isTauri() ? null : site;

    if (api) clearRecoverPoll();
    else ensureRecoverPoll();
    return api;
  } finally {
    connectivity.probing = false;
  }
}

function scheduleProbe(delayMs = 0) {
  if (probeTimer) clearTimeout(probeTimer);
  probeTimer = setTimeout(() => {
    void refreshConnectivityProbe();
  }, delayMs);
}

function onBrowserOnline() {
  connectivity.browserOnline = true;
  scheduleProbe(0);
}

function onBrowserOffline() {
  connectivity.browserOnline = false;
  connectivity.apiReachable = false;
  connectivity.edgeReachable = false;
  if (!isTauri()) connectivity.siteReachable = false;
  ensureRecoverPoll();
}

function onVisibility() {
  if (document.visibilityState !== 'visible') return;
  if (!connectivity.browserOnline) return;
  // Docker pause/resume does not fire window online/offline — re-check on focus.
  scheduleProbe(0);
}

/** Idempotent: call once from AppShell. */
export function startConnectivityTracking(): () => void {
  if (typeof window === 'undefined') return () => {};
  connectivity.browserOnline = isOnline();
  if (started) {
    scheduleProbe(0);
    return () => {};
  }
  started = true;
  window.addEventListener('online', onBrowserOnline);
  window.addEventListener('offline', onBrowserOffline);
  window.addEventListener('focus', onVisibility);
  document.addEventListener('visibilitychange', onVisibility);
  scheduleProbe(0);
  return () => {
    window.removeEventListener('online', onBrowserOnline);
    window.removeEventListener('offline', onBrowserOffline);
    window.removeEventListener('focus', onVisibility);
    document.removeEventListener('visibilitychange', onVisibility);
    if (probeTimer) clearTimeout(probeTimer);
    probeTimer = null;
    clearRecoverPoll();
    started = false;
  };
}
