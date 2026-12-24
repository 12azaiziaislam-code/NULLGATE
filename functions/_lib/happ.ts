import { toBase64Utf8 } from './crypto';
import type { Env } from './types';

const HAPP_ANNOUNCE_TEXT =
  'Unlimited devices supported — speed decreases as more devices connect simultaneously.';

// Per-isolate memory cache for Happ encrypted deep links
const happMemoryCache = new Map<string, string>();

async function shortHash(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  const bytes = new Uint8Array(digest).slice(0, 8);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Encrypt a raw subscription URL using Happ's official v2 encryption endpoint
 * (`POST https://crypto.happ.su/api-v2.php`). Caches in memory + D1 settings
 * and falls back gracefully to `happ://add/<rawUrl>` if upstream fails.
 */
export async function getEncryptedHappUrl(env: Env, rawSubUrl: string): Promise<string> {
  const cachedMem = happMemoryCache.get(rawSubUrl);
  if (cachedMem) return cachedMem;

  const cacheKey = `happ_crypt_${await shortHash(rawSubUrl)}`;

  try {
    const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?')
      .bind(cacheKey)
      .first<{ value: string }>();
    if (row?.value && row.value.startsWith('happ://crypt')) {
      happMemoryCache.set(rawSubUrl, row.value);
      return row.value;
    }
  } catch {
    // Non-fatal cache read failure
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const resp = await fetch('https://crypto.happ.su/api-v2.php', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/plain, */*',
        'User-Agent': 'NULLGATE/1.0',
      },
      body: JSON.stringify({ url: rawSubUrl }),
      signal: controller.signal,
    });

    if (resp.ok) {
      const text = (await resp.text()).trim();
      let encrypted = '';
      if (text.startsWith('happ://')) {
        encrypted = text;
      } else {
        try {
          const parsed = JSON.parse(text) as {
            encrypted_link?: string;
            url?: string;
            result?: string;
            data?: string;
          };
          encrypted =
            parsed.encrypted_link || parsed.url || parsed.result || parsed.data || '';
        } catch {
          encrypted = '';
        }
      }

      if (encrypted.startsWith('happ://')) {
        happMemoryCache.set(rawSubUrl, encrypted);
        try {
          await env.DB.prepare(
            'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)'
          )
            .bind(cacheKey, encrypted)
            .run();
        } catch {
          // Non-fatal cache write failure
        }
        return encrypted;
      }
    }
  } catch {
    // Fallback below
  } finally {
    clearTimeout(timer);
  }

  return `happ://add/${rawSubUrl}`;
}

export function buildHappHeaders(opts: {
  title: string;
  expiresAt: number;
  includeAnnounce?: boolean;
}): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'profile-title': `base64:${toBase64Utf8(opts.title)}`,
    'profile-update-interval': '1',
    'Hide-Settings': '1',
    'Subscription-Userinfo': `upload=0; download=0; total=0; expire=${Math.max(0, Math.floor(opts.expiresAt))}`,
    'Cache-Control': 'no-store, no-cache, must-revalidate',
  };

  if (opts.includeAnnounce) {
    headers['announce'] = `base64:${toBase64Utf8(HAPP_ANNOUNCE_TEXT)}`;
  }

  return headers;
}
