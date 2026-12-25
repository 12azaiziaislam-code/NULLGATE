import { toBase64Utf8 } from './crypto';
import type { Env } from './types';

export function buildDefaultActiveAnnounce(userId?: string, tierTag?: string): string {
  const badge = tierTag === 'vip' ? '👑 VIP • ' : '';
  const idPart = userId ? `🆔 ${userId} • ` : '';
  return `${badge}${idPart}♾️ Без лимита устройств\n⚡ Больше устройств = ниже скорость • 🔄 Обновить`;
}

export function buildStatusAnnounce(
  reason: 'expired' | 'banned' | 'paused' | 'invalid',
  userId?: string
): string {
  const idSuffix = userId ? ` • 🆔 ${userId}` : '';
  if (reason === 'banned') {
    return `🚫 Доступ ограничен${idSuffix}\n💬 Напишите в поддержку по кнопке 🔗`;
  }
  if (reason === 'paused') {
    return `❄️ Подписка на паузе${idSuffix}\n⏸ Время сохранено • Поддержка: кнопка 🔗`;
  }
  if (reason === 'invalid') {
    return `⚠️ Подписка не найдена\n🔑 Оформите доступ на nullgate.pages.dev 🔗`;
  }
  return `⏳ Подписка истекла${idSuffix}\n💎 Продлить: нажмите 🔗 или nullgate.pages.dev`;
}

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
  customAnnounce?: string;
  exhausted?: boolean;
  supportUrl?: string;
  fallbackUrl?: string | null;
}): Record<string, string> {
  const rawExpire = Math.max(0, Math.floor(opts.expiresAt));
  // In Happ/Clash Subscription-Userinfo, expire=0 means "unlimited / never expires".
  // When exhausted/expired/banned, always send a positive past timestamp (min 1) so
  // Happ's `sub-expire: 1` native expiration banner triggers reliably!
  const safeExpire = opts.exhausted && rawExpire === 0 ? 1 : rawExpire;
  const userinfo = opts.exhausted
    ? `upload=1; download=0; total=1; expire=${safeExpire}`
    : `upload=0; download=0; total=0; expire=${safeExpire}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'profile-title': `base64:${toBase64Utf8(opts.title)}`,
    'profile-update-interval': '1',
    'Hide-Settings': '1',
    'Subscription-Userinfo': userinfo,
    'sub-expire': '1',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
  };

  if (opts.fallbackUrl) {
    headers['fallback-url'] = opts.fallbackUrl;
  }

  if (opts.supportUrl) {
    headers['support-url'] = opts.supportUrl;
    headers['profile-web-page-url'] = opts.supportUrl;
    headers['sub-expire-button-link'] = opts.supportUrl;
    headers['announce-url'] = opts.supportUrl;
  }

  if (opts.customAnnounce) {
    headers['announce'] = `base64:${toBase64Utf8(opts.customAnnounce)}`;
  } else if (opts.includeAnnounce) {
    headers['announce'] = `base64:${toBase64Utf8(buildDefaultActiveAnnounce())}`;
  }

  return headers;
}

/**
 * Returns a single 100% schema-valid non-connectable VLESS JSON config (127.0.0.1:1)
 * so Happ NEVER throws a parse error (unlike `blackhole`-only JSON which Happ rejects,
 * keeping stale working servers cached!). Happ cleanly accepts this VLESS placeholder,
 * immediately wipes all previously cached servers, applies the EXPIRED title/announce/
 * sub-expire banners, and leaves only this non-functional renewal notice card.
 */
export function buildExpiredNoticePayload(reason: 'expired' | 'banned' | 'paused'): string {
  const remark =
    reason === 'banned'
      ? '🚫 Доступ ограничен • Поддержка 🔗'
      : reason === 'paused'
        ? '❄️ Подписка на паузе • Время сохранено'
        : '⏳ Подписка истекла • Продлить 🔗';

  const description =
    reason === 'banned'
      ? '🚫 Аккаунт заблокирован • Напишите в поддержку'
      : reason === 'paused'
        ? '❄️ Подписка заморожена • Время сохранено'
        : '💎 Нажмите 🔗 чтобы продлить доступ на nullgate.pages.dev';

  const placeholder = {
    remarks: remark,
    meta: {
      serverDescription: description,
    },
    log: { loglevel: 'none' },
    dns: {
      tag: 'dns-in',
      servers: ['8.8.8.8', '1.1.1.1'],
      queryStrategy: 'UseIPv4',
    },
    inbounds: [
      {
        tag: 'socks',
        port: 10808,
        listen: '127.0.0.1',
        protocol: 'socks',
        settings: { auth: 'noauth', udp: false },
      },
    ],
    outbounds: [
      {
        tag: 'proxy',
        protocol: 'vless',
        settings: {
          address: '127.0.0.1',
          port: 1,
          id: '00000000-0000-0000-0000-000000000000',
          encryption: 'none',
        },
        streamSettings: {
          network: 'tcp',
          security: 'none',
        },
      },
      {
        tag: 'direct',
        protocol: 'freedom',
      },
      {
        tag: 'block',
        protocol: 'blackhole',
        settings: { response: { type: 'http' } },
      },
    ],
  };

  return JSON.stringify([placeholder]);
}
