import type { ConfigValidationError, RuntimeConnectionConfig } from './types';

const DEFAULT_URL = 'http://127.0.0.1:54321';

export function defaultConnectionConfig(): RuntimeConnectionConfig {
  return { supabaseUrl: DEFAULT_URL, publishableKey: '' };
}

/** Trim and strip a single trailing slash (not the root `/`). */
export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 1) return trimmed;
  return trimmed.replace(/\/+$/, '');
}

export function validateUrl(raw: string): ConfigValidationError | null {
  const normalized = normalizeUrl(raw);
  if (!normalized) return 'url_empty';
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return 'url_invalid';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return 'url_bad_protocol';
  }
  return null;
}

function isJwtShape(key: string): boolean {
  const parts = key.split('.');
  return parts.length === 3 && parts.every((p) => p.length > 0);
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const payload = parts[1]!.replace(/-/g, '+').replace(/_/g, '/');
    const pad = payload.length % 4 === 0 ? '' : '='.repeat(4 - (payload.length % 4));
    const json = atob(payload + pad);
    const data = JSON.parse(json) as unknown;
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Empty key is allowed (guest/offline). Rejects `sb_secret` substring first,
 * then JWT payload `role === service_role`.
 */
export function assertPublishableKey(key: string): ConfigValidationError | null {
  const trimmed = key.trim();
  if (!trimmed) return null;
  if (trimmed.toLowerCase().includes('sb_secret')) return 'key_sb_secret';
  if (isJwtShape(trimmed)) {
    const payload = decodeJwtPayload(trimmed);
    if (payload && payload.role === 'service_role') return 'key_service_role';
  }
  return null;
}

export function validateConnectionConfig(
  cfg: RuntimeConnectionConfig,
): ConfigValidationError | null {
  return validateUrl(cfg.supabaseUrl) ?? assertPublishableKey(cfg.publishableKey);
}

export function parseAppsettingsJson(raw: string): RuntimeConnectionConfig | null {
  try {
    const data = JSON.parse(raw) as unknown;
    if (!data || typeof data !== 'object') return null;
    const obj = data as Record<string, unknown>;
    const supabaseUrl = typeof obj.supabaseUrl === 'string' ? obj.supabaseUrl : null;
    const publishableKey = typeof obj.publishableKey === 'string' ? obj.publishableKey : null;
    if (supabaseUrl == null || publishableKey == null) return null;
    return {
      supabaseUrl: normalizeUrl(supabaseUrl),
      publishableKey: publishableKey.trim(),
    };
  } catch {
    return null;
  }
}

export function serializeAppsettings(cfg: RuntimeConnectionConfig): string {
  return `${JSON.stringify(
    {
      supabaseUrl: normalizeUrl(cfg.supabaseUrl),
      publishableKey: cfg.publishableKey.trim(),
    },
    null,
    2,
  )}\n`;
}

/** Merge file overlay onto baked defaults (file wins when present and valid). */
export function mergeConfig(
  baked: RuntimeConnectionConfig,
  file: RuntimeConnectionConfig | null,
): RuntimeConnectionConfig {
  if (!file) return { ...baked };
  return {
    supabaseUrl: normalizeUrl(file.supabaseUrl) || baked.supabaseUrl,
    publishableKey: file.publishableKey.trim(),
  };
}
