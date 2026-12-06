import { describe, expect, it } from 'vitest';
import {
  assertPublishableKey,
  mergeConfig,
  normalizeUrl,
  parseAppsettingsJson,
  validateUrl,
} from './validate';
import { wipeKindForChange } from './wipe';

function b64url(obj: unknown): string {
  const json = JSON.stringify(obj);
  const b64 = Buffer.from(json, 'utf8').toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fakeJwt(payload: Record<string, unknown>): string {
  return `${b64url({ alg: 'HS256' })}.${b64url(payload)}.sig`;
}

describe('normalizeUrl / validateUrl', () => {
  it('trims and strips trailing slashes', () => {
    expect(normalizeUrl(' https://x.supabase.co/ ')).toBe('https://x.supabase.co');
    expect(normalizeUrl('http://127.0.0.1:54321///')).toBe('http://127.0.0.1:54321');
  });

  it('accepts http and https', () => {
    expect(validateUrl('https://example.com')).toBeNull();
    expect(validateUrl('http://127.0.0.1:54321')).toBeNull();
  });

  it('rejects empty and bad protocols', () => {
    expect(validateUrl('')).toBe('url_empty');
    expect(validateUrl('ftp://x')).toBe('url_bad_protocol');
    expect(validateUrl('not a url')).toBe('url_invalid');
  });
});

describe('assertPublishableKey', () => {
  it('allows empty key', () => {
    expect(assertPublishableKey('')).toBeNull();
    expect(assertPublishableKey('   ')).toBeNull();
  });

  it('rejects sb_secret substring first', () => {
    expect(assertPublishableKey('sb_secret_abc')).toBe('key_sb_secret');
    expect(assertPublishableKey('prefix-SB_SECRET-suffix')).toBe('key_sb_secret');
  });

  it('rejects JWT with role service_role', () => {
    const token = fakeJwt({ role: 'service_role', ref: 'x' });
    expect(assertPublishableKey(token)).toBe('key_service_role');
  });

  it('allows JWT anon / publishable-shaped and sb_publishable', () => {
    expect(assertPublishableKey(fakeJwt({ role: 'anon' }))).toBeNull();
    expect(assertPublishableKey('sb_publishable_abc123')).toBeNull();
  });
});

describe('mergeConfig / parse', () => {
  it('parses appsettings and merges over baked', () => {
    const baked = { supabaseUrl: 'http://127.0.0.1:54321', publishableKey: 'baked' };
    const raw = JSON.stringify({
      supabaseUrl: 'https://proj.supabase.co/',
      publishableKey: 'file-key',
    });
    const file = parseAppsettingsJson(raw);
    expect(file).not.toBeNull();
    expect(mergeConfig(baked, file)).toEqual({
      supabaseUrl: 'https://proj.supabase.co',
      publishableKey: 'file-key',
    });
  });

  it('keeps baked when file missing', () => {
    const baked = { supabaseUrl: 'http://127.0.0.1:54321', publishableKey: 'baked' };
    expect(mergeConfig(baked, null)).toEqual(baked);
  });
});

describe('wipeKindForChange', () => {
  const base = { supabaseUrl: 'http://127.0.0.1:54321', publishableKey: 'k1' };

  it('returns none when unchanged', () => {
    expect(wipeKindForChange(base, { ...base })).toBe('none');
  });

  it('clears IDB on URL change', () => {
    expect(
      wipeKindForChange(base, {
        supabaseUrl: 'https://other.supabase.co',
        publishableKey: 'k1',
      }),
    ).toBe('sign_out_and_clear_idb');
  });

  it('sign-out only on key change', () => {
    expect(
      wipeKindForChange(base, {
        supabaseUrl: 'http://127.0.0.1:54321',
        publishableKey: 'k2',
      }),
    ).toBe('sign_out');
  });
});
