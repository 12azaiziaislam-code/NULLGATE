import { Hono } from 'hono';
import {
  USER_COOKIE_NAME,
  clearSessionCookie,
  generateSubToken,
  generateUserId,
  getSessionCookie,
  nowUnix,
  setSessionCookie,
  signJwt,
  timingSafeEqual,
  verifyJwt,
} from '../crypto';
import {
  buildExpiredNoticePayload,
  buildHappHeaders,
  getEncryptedHappUrl,
} from '../happ';
import type {
  ActivationCodeRow,
  ChatMessageRow,
  Env,
  ServerRow,
  UserRow,
  UserSessionPayload,
} from '../types';

const USER_SESSION_TTL = 60 * 60 * 24 * 30; // 30 days
const SERVERS_PER_SUBSCRIPTION = 30;
const MOBILE_FRIENDLY_PORTS = new Set([443, 8443, 2053, 2083, 2087, 2096]);

interface CachedServerNode {
  id: string;
  country_code: string;
  port: number;
  protocol: string;
  ping_ms: number;
  injected_xray_json: string;
}

// Short-lived per-isolate cache of the active verified server pool (15s TTL)
let activePoolCache: { nodes: CachedServerNode[]; expiresAtMs: number } | null = null;
const POOL_CACHE_TTL_MS = 15_000;

function fnv1aHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

async function getActiveServerPool(db: D1Database): Promise<CachedServerNode[]> {
  const nowMs = Date.now();
  if (activePoolCache && activePoolCache.expiresAtMs > nowMs) {
    return activePoolCache.nodes;
  }

  const rows = await db
    .prepare(
      `SELECT id, country_code, port, protocol, ping_ms, injected_xray_json
       FROM servers
       WHERE is_active = 1
       ORDER BY ping_ms ASC`
    )
    .all<CachedServerNode>();

  const nodes = (rows.results ?? []).filter((r) => {
    const raw = (r.injected_xray_json || '').trim();
    return raw.startsWith('{') && raw.endsWith('}');
  });

  // Prioritize mobile-friendly TSPU ports (443/8443) + REALITY + lowest Russia Eyeball ping
  nodes.sort((a, b) => {
    const aPort = MOBILE_FRIENDLY_PORTS.has(a.port) ? 0 : 1;
    const bPort = MOBILE_FRIENDLY_PORTS.has(b.port) ? 0 : 1;
    if (aPort !== bPort) return aPort - bPort;
    const aRel = a.protocol.toUpperCase().includes('REALITY') ? 0 : 1;
    const bRel = b.protocol.toUpperCase().includes('REALITY') ? 0 : 1;
    if (aRel !== bRel) return aRel - bRel;
    return a.ping_ms - b.ping_ms;
  });

  activePoolCache = { nodes, expiresAtMs: nowMs + POOL_CACHE_TTL_MS };
  return nodes;
}

function parsePreferredCountries(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed
          .map((c) => String(c || '').trim().toUpperCase())
          .filter((c) => /^[A-Z]{2}$/.test(c))
      )
    );
  } catch {
    return [];
  }
}

/**
 * Smart Per-User Load-Balanced Server Allocator:
 * - Respects exact per-user `server_limit` (1..150, default 30).
 * - Respects optional `preferred_countries` ISO-2 whitelist (gracefully falls back if empty).
 * - Deterministically distributes users across distinct server cohorts using
 *   `user.id + sub_salt` hash so Admin "Shuffle Nodes" gives a fresh set instantly!
 */
async function buildUserHappPayload(db: D1Database, user: UserRow): Promise<string> {
  const fullPool = await getActiveServerPool(db);
  if (fullPool.length === 0) return '[]';

  const targetCount = Math.max(
    1,
    Math.min(150, Number(user.server_limit) || SERVERS_PER_SUBSCRIPTION)
  );
  const preferred = parsePreferredCountries(user.preferred_countries);
  let pool = fullPool;
  if (preferred.length > 0) {
    const allowedSet = new Set(preferred);
    const filtered = fullPool.filter((n) => allowedSet.has((n.country_code || '').toUpperCase()));
    if (filtered.length > 0) {
      pool = filtered;
    }
  }

  // Group verified servers by country (each group is already sorted by quality + lowest ping)
  const byCountry = new Map<string, CachedServerNode[]>();
  for (const node of pool) {
    const cc = (node.country_code || 'XX').toUpperCase();
    const list = byCountry.get(cc);
    if (list) list.push(node);
    else byCountry.set(cc, [node]);
  }

  // Order countries by their fastest available server
  const countryGroups = Array.from(byCountry.values()).sort(
    (a, b) => a[0].ping_ms - b[0].ping_ms
  );

  const salt = Number(user.sub_salt) || 0;
  const userSlot = fnv1aHash(`${user.id}:${salt}`);
  const selected: CachedServerNode[] = [];
  const pickedIds = new Set<string>();
  const maxRounds = Math.max(12, Math.ceil(targetCount / Math.max(1, countryGroups.length)) + 6);

  // Multi-pass round-robin across countries with per-user cohort offset
  for (let round = 0; round < maxRounds && selected.length < targetCount; round++) {
    let addedInRound = false;
    for (let cIdx = 0; cIdx < countryGroups.length && selected.length < targetCount; cIdx++) {
      const grp = countryGroups[cIdx];
      const sliceLen = Math.min(grp.length, Math.max(10, targetCount));
      if (round >= sliceLen) continue;
      const pickIdx = (userSlot + cIdx + round) % sliceLen;
      const candidate = grp[pickIdx];
      if (!pickedIds.has(candidate.id)) {
        pickedIds.add(candidate.id);
        selected.push(candidate);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
  }

  // Fallback fill up to targetCount from active pool
  for (const node of pool) {
    if (selected.length >= targetCount) break;
    if (!pickedIds.has(node.id)) {
      pickedIds.add(node.id);
      selected.push(node);
    }
  }

  selected.sort((a, b) => a.ping_ms - b.ping_ms);
  return `[${selected.map((s) => s.injected_xray_json.trim()).join(',')}]`;
}

async function getAuthenticatedUser(
  env: Env,
  cookieToken: string | undefined
): Promise<UserRow | null> {
  if (!cookieToken) return null;
  const payload = await verifyJwt<UserSessionPayload>(cookieToken, env.JWT_SECRET);
  if (!payload || payload.role !== 'user' || !payload.userId) return null;

  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(payload.userId)
    .first<UserRow>();
  if (!user) return null;
  return user;
}

export function createPublicRoutes(): Hono<{ Bindings: Env }> {
  const router = new Hono<{ Bindings: Env }>();

  // Health check
  router.get('/health', async (c) => {
    try {
      const dbCheck = await c.env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
      return c.json({
        status: 'ok',
        service: 'nullgate-api',
        database: dbCheck?.ok === 1 ? 'connected' : 'degraded',
        timestamp: nowUnix(),
      });
    } catch (err) {
      return c.json(
        {
          status: 'error',
          service: 'nullgate-api',
          database: 'unreachable',
          error: err instanceof Error ? err.message : 'Unknown error',
        },
        500
      );
    }
  });

  // 1. Public Stats (NEVER exposes raw server configs or IPs)
  router.get('/public/stats', async (c) => {
    const [countryRows, aggRow, settingsRows] = await Promise.all([
      c.env.DB.prepare(
        `SELECT country_code, country_name, flag, COUNT(*) AS count, MIN(ping_ms) AS min_ping_ms
         FROM servers
         WHERE is_active = 1
         GROUP BY country_code, country_name, flag
         ORDER BY min_ping_ms ASC`
      ).all<{
        country_code: string;
        country_name: string;
        flag: string;
        count: number;
        min_ping_ms: number;
      }>(),
      c.env.DB.prepare(
        `SELECT COUNT(*) AS active_servers, ROUND(AVG(ping_ms)) AS avg_ping_ms
         FROM servers
         WHERE is_active = 1`
      ).first<{ active_servers: number; avg_ping_ms: number | null }>(),
      c.env.DB.prepare(
        `SELECT key, value FROM settings
         WHERE key IN ('ggsel_url_1m', 'ggsel_url_3m', 'last_scan_at', 'last_scan_stats')`
      ).all<{ key: string; value: string }>(),
    ]);

    const settingsMap: Record<string, string> = {};
    for (const row of settingsRows.results ?? []) {
      settingsMap[row.key] = row.value;
    }

    return c.json({
      active_servers: aggRow?.active_servers ?? 0,
      avg_ping_ms: aggRow?.avg_ping_ms ?? null,
      countries: countryRows.results ?? [],
      last_scan_at: Number(settingsMap.last_scan_at || 0),
      ggsel_url_1m: settingsMap.ggsel_url_1m || 'https://ggsel.net/',
      ggsel_url_3m: settingsMap.ggsel_url_3m || 'https://ggsel.net/',
    });
  });

  // 2. Atomic Code Redemption & Permanent Account Binding
  router.post('/auth/redeem', async (c) => {
    let body: { code?: string };
    try {
      body = await c.req.json<{ code?: string }>();
    } catch {
      return c.json({ error: 'Invalid JSON payload.' }, 400);
    }

    const normalizedCode = (body.code || '').trim().toUpperCase();
    if (!normalizedCode || normalizedCode.length < 4 || normalizedCode.length > 64) {
      return c.json({ error: 'Please enter a valid activation code.' }, 400);
    }

    let codeRow = await c.env.DB.prepare('SELECT * FROM activation_codes WHERE code = ?')
      .bind(normalizedCode)
      .first<ActivationCodeRow>();

    if (!codeRow) {
      return c.json({ error: 'Activation code not found.' }, 404);
    }

    if (codeRow.status === 'revoked') {
      return c.json({ error: 'This activation code has been revoked.' }, 400);
    }

    const now = nowUnix();

    // Case A: First-time atomic redemption
    if (codeRow.status === 'available') {
      const claim = await c.env.DB.prepare(
        `UPDATE activation_codes
         SET status = 'redeemed', redeemed_at = ?
         WHERE id = ? AND status = 'available'`
      )
        .bind(now, codeRow.id)
        .run();

      if ((claim.meta?.changes ?? 0) === 1) {
        const userId = generateUserId();
        const subToken = generateSubToken();
        const expiresAt = now + codeRow.duration_seconds;

        try {
          await c.env.DB.batch([
            c.env.DB.prepare(
              `INSERT INTO users (id, sub_token, plan_type, expires_at, is_banned, ban_reason, bound_code_id, created_at)
               VALUES (?, ?, ?, ?, 0, NULL, ?, ?)`
            ).bind(userId, subToken, codeRow.plan_type, expiresAt, codeRow.id, now),
            c.env.DB.prepare(
              `UPDATE activation_codes
               SET redeemed_by_user_id = ?
               WHERE id = ?`
            ).bind(userId, codeRow.id),
          ]);
        } catch (err) {
          // Roll back unclaimed reservation on unexpected DB error
          await c.env.DB.prepare(
            `UPDATE activation_codes
             SET status = 'available', redeemed_at = NULL
             WHERE id = ? AND redeemed_by_user_id IS NULL`
          )
            .bind(codeRow.id)
            .run();
          return c.json(
            { error: 'Failed to activate code. Please try again.', detail: String(err) },
            500
          );
        }

        const jwt = await signJwt<UserSessionPayload>(
          { role: 'user', userId, subToken },
          c.env.JWT_SECRET,
          USER_SESSION_TTL
        );
        setSessionCookie(c, USER_COOKIE_NAME, jwt, USER_SESSION_TTL);

        return c.json({
          success: true,
          redirect: '/profile',
          isNew: true,
        });
      }

      // Lost race against concurrent redemption: reload row and handle as Case B
      codeRow = await c.env.DB.prepare('SELECT * FROM activation_codes WHERE id = ?')
        .bind(codeRow.id)
        .first<ActivationCodeRow>();
      if (!codeRow) {
        return c.json({ error: 'Activation code not found.' }, 404);
      }
    }

    // Case B: Code already redeemed -> permanently bound to redeemed_by_user_id
    if (codeRow.status === 'redeemed') {
      if (!codeRow.redeemed_by_user_id) {
        return c.json(
          { error: 'This activation code has already been used and locked.' },
          403
        );
      }

      const boundUser = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?')
        .bind(codeRow.redeemed_by_user_id)
        .first<UserRow>();

      if (!boundUser) {
        return c.json(
          { error: 'This activation code has already been used and locked.' },
          403
        );
      }

      if (boundUser.is_banned === 1) {
        return c.json(
          {
            error: 'Account suspended.',
            ban_reason: boundUser.ban_reason || null,
          },
          403
        );
      }

      const jwt = await signJwt<UserSessionPayload>(
        { role: 'user', userId: boundUser.id, subToken: boundUser.sub_token },
        c.env.JWT_SECRET,
        USER_SESSION_TTL
      );
      setSessionCookie(c, USER_COOKIE_NAME, jwt, USER_SESSION_TTL);

      return c.json({
        success: true,
        redirect: '/profile',
        isNew: false,
      });
    }

    return c.json({ error: 'This activation code cannot be used.' }, 400);
  });

  // 3. Logout
  router.post('/auth/logout', (c) => {
    clearSessionCookie(c, USER_COOKIE_NAME);
    return c.json({ success: true });
  });

  // 4. User Profile (Privacy-strict: never exposes activation_codes details)
  router.get('/profile', async (c) => {
    const user = await getAuthenticatedUser(c.env, getSessionCookie(c, USER_COOKIE_NAME));
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const serverNow = nowUnix();
    const isExpired = user.expires_at <= serverNow;
    const isBanned = user.is_banned === 1;

    const origin = new URL(c.req.url).origin;
    const relayRow = await c.env.DB.prepare(
      "SELECT value FROM settings WHERE key = 'sub_relay_url'"
    ).first<{ value: string }>();
    const relayBase = (relayRow?.value || '').trim().replace(/\/+$/, '');
    const subBase =
      relayBase && (relayBase.startsWith('https://') || relayBase.startsWith('http://'))
        ? relayBase
        : origin;
    const rawSubUrl = `${subBase}/api/sub/${user.sub_token}`;

    const [serverCountRow, unreadRow, encryptedHappUrl] = await Promise.all([
      c.env.DB.prepare('SELECT COUNT(*) AS count FROM servers WHERE is_active = 1').first<{
        count: number;
      }>(),
      c.env.DB.prepare(
        `SELECT COUNT(*) AS count FROM chat_messages
         WHERE user_id = ? AND sender = 'admin' AND is_read = 0`
      )
        .bind(user.id)
        .first<{ count: number }>(),
      getEncryptedHappUrl(c.env, rawSubUrl),
    ]);

    return c.json({
      user: {
        id: user.id,
        plan_type: user.plan_type,
        expires_at: user.expires_at,
        created_at: user.created_at,
        last_sub_fetch_at: user.last_sub_fetch_at,
      },
      server_now: serverNow,
      is_expired: isExpired,
      is_banned: isBanned,
      ban_reason: isBanned ? user.ban_reason : null,
      active_servers: serverCountRow?.count ?? 0,
      unread_admin_messages: unreadRow?.count ?? 0,
      raw_sub_url: rawSubUrl,
      encrypted_happ_url: encryptedHappUrl,
    });
  });

  // 5. User Support Chat
  router.get('/profile/chat', async (c) => {
    const user = await getAuthenticatedUser(c.env, getSessionCookie(c, USER_COOKIE_NAME));
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const messages = await c.env.DB.prepare(
      `SELECT id, user_id, sender, message, is_read, created_at
       FROM chat_messages
       WHERE user_id = ?
       ORDER BY created_at ASC, id ASC
       LIMIT 200`
    )
      .bind(user.id)
      .all<ChatMessageRow>();

    // Mark admin replies as read
    await c.env.DB.prepare(
      `UPDATE chat_messages
       SET is_read = 1
       WHERE user_id = ? AND sender = 'admin' AND is_read = 0`
    )
      .bind(user.id)
      .run();

    return c.json({
      messages: messages.results ?? [],
    });
  });

  router.post('/profile/chat', async (c) => {
    const user = await getAuthenticatedUser(c.env, getSessionCookie(c, USER_COOKIE_NAME));
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    if (user.is_banned === 1) {
      return c.json({ error: 'Account suspended.' }, 403);
    }

    let body: { message?: string };
    try {
      body = await c.req.json<{ message?: string }>();
    } catch {
      return c.json({ error: 'Invalid JSON payload.' }, 400);
    }

    const text = (body.message || '').trim();
    if (!text) {
      return c.json({ error: 'Message cannot be empty.' }, 400);
    }
    if (text.length > 2000) {
      return c.json({ error: 'Message is too long (max 2000 characters).' }, 400);
    }

    const now = nowUnix();
    const res = await c.env.DB.prepare(
      `INSERT INTO chat_messages (user_id, sender, message, is_read, created_at)
       VALUES (?, 'user', ?, 0, ?)`
    )
      .bind(user.id, text, now)
      .run();

    return c.json(
      {
        success: true,
        message: {
          id: res.meta?.last_row_id ?? 0,
          user_id: user.id,
          sender: 'user',
          message: text,
          is_read: 0,
          created_at: now,
        },
      },
      201
    );
  });

  // 6. Happ Subscription Delivery Engine
  router.get('/sub/:subToken', async (c) => {
    const subToken = c.req.param('subToken')?.trim();
    const now = nowUnix();

    const origin = new URL(c.req.url).origin;
    const renewUrl = `${origin}/profile`;

    if (!subToken || subToken.length < 16) {
      return new Response(buildExpiredNoticePayload('expired'), {
        status: 200,
        headers: buildHappHeaders({
          title: 'NULLGATE | EXPIRED',
          expiresAt: 0,
          exhausted: true,
          supportUrl: renewUrl,
          customAnnounce:
            'Подписка недействительна или истекла. Продлите доступ на nullgate.pages.dev | Subscription expired. Renew at nullgate.pages.dev',
        }),
      });
    }

    const user = await c.env.DB.prepare('SELECT * FROM users WHERE sub_token = ?')
      .bind(subToken)
      .first<UserRow>();

    if (!user) {
      return new Response(buildExpiredNoticePayload('expired'), {
        status: 200,
        headers: buildHappHeaders({
          title: 'NULLGATE | EXPIRED',
          expiresAt: 0,
          exhausted: true,
          supportUrl: renewUrl,
          customAnnounce:
            'Подписка не найдена или удалена. Оформите доступ на nullgate.pages.dev | Subscription not found. Renew at nullgate.pages.dev',
        }),
      });
    }

    // Record fetch telemetry asynchronously so Happ never waits on a D1 write
    const updatePromise = c.env.DB.prepare(
      'UPDATE users SET last_sub_fetch_at = ? WHERE id = ?'
    )
      .bind(now, user.id)
      .run()
      .catch(() => {});

    if (c.executionCtx && typeof c.executionCtx.waitUntil === 'function') {
      c.executionCtx.waitUntil(updatePromise);
    }

    if (user.is_banned === 1) {
      return new Response(buildExpiredNoticePayload('banned'), {
        status: 200,
        headers: buildHappHeaders({
          title: 'NULLGATE | SUSPENDED',
          expiresAt: user.expires_at,
          exhausted: true,
          supportUrl: renewUrl,
          customAnnounce:
            'Аккаунт заблокирован. Обратитесь в поддержку в личном кабинете nullgate.pages.dev | Account suspended. Contact support.',
        }),
      });
    }

    if (user.expires_at <= now) {
      return new Response(buildExpiredNoticePayload('expired'), {
        status: 200,
        headers: buildHappHeaders({
          title: 'NULLGATE | EXPIRED',
          expiresAt: user.expires_at,
          exhausted: true,
          supportUrl: renewUrl,
          customAnnounce:
            'Срок действия подписки истёк! Продлите доступ на nullgate.pages.dev | Subscription expired. Renew at nullgate.pages.dev',
        }),
      });
    }

    const payloadJson = await buildUserHappPayload(c.env.DB, user);
    const customAnnounce = (user.happ_announce || '').trim() || undefined;
    const subTitle = user.tier_tag === 'vip' ? 'NULLGATE VPN • VIP' : 'NULLGATE VPN';

    return new Response(payloadJson, {
      status: 200,
      headers: buildHappHeaders({
        title: subTitle,
        expiresAt: user.expires_at,
        includeAnnounce: true,
        customAnnounce,
        supportUrl: renewUrl,
      }),
    });
  });

  // 7. Internal Engine Sync Endpoint (GitHub Actions -> D1)
  router.post('/internal/sync-servers', async (c) => {
    const authHeader = c.req.header('Authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token || !c.env.INTERNAL_SYNC_SECRET || !timingSafeEqual(token, c.env.INTERNAL_SYNC_SECRET)) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    interface IncomingServer {
      id: string;
      fingerprint_hash: string;
      country_code: string;
      country_name: string;
      flag: string;
      remark: string;
      protocol: string;
      address: string;
      port: number;
      ping_ms: number;
      ru_verified?: number;
      gemini_verified?: number;
      source_name?: string | null;
      raw_params_json: string | Record<string, unknown>;
      injected_xray_json: string | Record<string, unknown>;
      is_active?: number;
      checked_at?: number;
    }

    let body: {
      servers?: IncomingServer[];
      scan_stats?: Record<string, unknown>;
      stats?: Record<string, unknown>;
      scanned_at?: number;
    };

    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON payload.' }, 400);
    }

    const now = Number(body.scanned_at) || nowUnix();
    const incomingServers = Array.isArray(body.servers) ? body.servers : [];
    const scanStats = body.scan_stats ?? body.stats ?? {
      active: incomingServers.length,
      verified: incomingServers.length,
      status: incomingServers.length > 0 ? 'ok' : 'empty',
    };

    const validServers = incomingServers.filter(
      (srv) => srv && srv.id && srv.fingerprint_hash && srv.address && srv.port
    );

    let replaced = false;

    // Zero-downtime chunked D1 sync:
    // 1) Upsert all incoming servers in safe batches of 50 tagged with `checked_at = now`
    // 2) Atomically prune stale rows (`checked_at != now`) and update telemetry settings
    if (validServers.length > 0) {
      replaced = true;
      const CHUNK_SIZE = 50;

      for (let i = 0; i < validServers.length; i += CHUNK_SIZE) {
        const chunk = validServers.slice(i, i + CHUNK_SIZE);
        const chunkStmts: D1PreparedStatement[] = chunk.map((srv) => {
          const rawParams =
            typeof srv.raw_params_json === 'string'
              ? srv.raw_params_json
              : JSON.stringify(srv.raw_params_json ?? {});
          const injectedJson =
            typeof srv.injected_xray_json === 'string'
              ? srv.injected_xray_json
              : JSON.stringify(srv.injected_xray_json ?? {});

          return c.env.DB.prepare(
            `INSERT OR REPLACE INTO servers (
              id, fingerprint_hash, country_code, country_name, flag, remark, protocol,
              address, port, ping_ms, ru_verified, gemini_verified, source_name,
              raw_params_json, injected_xray_json, is_active, checked_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            String(srv.id),
            String(srv.fingerprint_hash),
            String(srv.country_code || 'XX').toUpperCase(),
            String(srv.country_name || 'Unknown'),
            String(srv.flag || '🌐'),
            String(srv.remark || 'NULLGATE Node'),
            String(srv.protocol || 'VLESS / TCP / REALITY + Fragment'),
            String(srv.address),
            Number(srv.port),
            Math.max(0, Math.round(Number(srv.ping_ms) || 0)),
            srv.ru_verified === 0 ? 0 : 1,
            srv.gemini_verified === 0 ? 0 : 1,
            srv.source_name ?? null,
            rawParams,
            injectedJson,
            srv.is_active === 0 ? 0 : 1,
            now
          );
        });
        await c.env.DB.batch(chunkStmts);
      }

      await c.env.DB.batch([
        c.env.DB.prepare('DELETE FROM servers WHERE checked_at != ?').bind(now),
        c.env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(
          'last_scan_at',
          String(now)
        ),
        c.env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(
          'last_scan_stats',
          JSON.stringify(scanStats)
        ),
      ]);
    } else {
      await c.env.DB.batch([
        c.env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(
          'last_scan_at',
          String(now)
        ),
        c.env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(
          'last_scan_stats',
          JSON.stringify(scanStats)
        ),
      ]);
    }

    // Invalidate per-isolate server pool cache immediately after sync
    activePoolCache = null;

    return c.json({
      success: true,
      replaced,
      synced_count: replaced ? validServers.length : 0,
      scanned_at: now,
    });
  });

  // 8. Internal Active Servers Feed for 20-Minute Dead-Server Pruner
  router.get('/internal/active-servers', async (c) => {
    const authHeader = c.req.header('Authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token || !c.env.INTERNAL_SYNC_SECRET || !timingSafeEqual(token, c.env.INTERNAL_SYNC_SECRET)) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const rows = await c.env.DB.prepare(
      `SELECT id, injected_xray_json FROM servers WHERE is_active = 1 ORDER BY ping_ms ASC`
    ).all<{ id: string; injected_xray_json: string }>();

    return c.json({
      count: (rows.results ?? []).length,
      servers: rows.results ?? [],
    });
  });

  // 9. Internal Dead-Server Pruner Endpoint (Deletes failing nodes immediately)
  router.post('/internal/prune-servers', async (c) => {
    const authHeader = c.req.header('Authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token || !c.env.INTERNAL_SYNC_SECRET || !timingSafeEqual(token, c.env.INTERNAL_SYNC_SECRET)) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    let body: { dead_ids?: string[] };
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON payload.' }, 400);
    }

    const deadIds = Array.isArray(body.dead_ids)
      ? body.dead_ids.map((id) => String(id).trim()).filter(Boolean)
      : [];

    if (deadIds.length > 0) {
      const CHUNK = 50;
      for (let i = 0; i < deadIds.length; i += CHUNK) {
        const chunk = deadIds.slice(i, i + CHUNK);
        const stmts = chunk.map((id) =>
          c.env.DB.prepare('DELETE FROM servers WHERE id = ?').bind(id)
        );
        await c.env.DB.batch(stmts);
      }
      activePoolCache = null;
    }

    return c.json({
      success: true,
      pruned_count: deadIds.length,
    });
  });

  return router;
}
