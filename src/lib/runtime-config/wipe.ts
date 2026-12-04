import type { RuntimeConnectionConfig, WipeKind } from './types';
import { normalizeUrl } from './validate';

export function configsEqual(a: RuntimeConnectionConfig, b: RuntimeConnectionConfig): boolean {
  return (
    normalizeUrl(a.supabaseUrl) === normalizeUrl(b.supabaseUrl) &&
    a.publishableKey.trim() === b.publishableKey.trim()
  );
}

/**
 * URL change → sign-out + clear IDB.
 * Key-only change → sign-out only.
 * No change → none.
 */
export function wipeKindForChange(
  prev: RuntimeConnectionConfig,
  next: RuntimeConnectionConfig,
): WipeKind {
  const prevUrl = normalizeUrl(prev.supabaseUrl);
  const nextUrl = normalizeUrl(next.supabaseUrl);
  const prevKey = prev.publishableKey.trim();
  const nextKey = next.publishableKey.trim();
  if (prevUrl === nextUrl && prevKey === nextKey) return 'none';
  if (prevUrl !== nextUrl) return 'sign_out_and_clear_idb';
  return 'sign_out';
}
