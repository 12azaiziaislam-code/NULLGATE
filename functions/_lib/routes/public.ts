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
import { buildHappHeaders, getEncryptedHappUrl } from '../happ';
import type {
  ActivationCodeRow,
  ChatMessageRow,
  Env,
  ServerRow,
  UserRow,
  UserSessionPayload,
} from '../types';

const USER_SESSION_TTL = 60 * 60 * 24 * 30; // 30 days

// Short-lived per-isolate cache for the pre-assembled Happ JSON subscription payload
let subPayloadCache: { json: string; expiresAtMs: number } | null = null;
const SUB_CACHE_TTL_MS = 15_000;

async function getFastHappPayload(db: D1Database): Promise<string> {
  const nowMs = Date.now();
  if (subPayloadCache && subPayloadCache.expiresAtMs > nowMs) {
    return subPayloadCache.json;
  }

  // Pick the #1 fastest server from EVERY verified country first, then top #2/#3
  // fastest backups up to 65 nodes (~240 KB raw / ~18 KB gzipped -> instant Happ refresh!)
  const rows = await db
    .prepare(
      `WITH ranked AS (
         SELECT
           injected_xray_json,
           ping_ms,
           ROW_NUMBER() OVER (PARTITION BY country_code ORDER BY ping_ms ASC) AS rn
         FROM servers
         WHERE is_active = 1
       )
       SELECT injected_xray_json
       FROM ranked
       WHERE rn <= 3
       ORDER BY rn ASC, ping_ms ASC
       LIMIT 65`
    )
    .all<Pick<ServerRow, 'injected_xray_json'>>();

  const parts: string[] = [];
  for (const row of rows.results ?? []) {
    const raw = (row.injected_xray_json || '').trim();
    if (raw.startsWith('{') && raw.endsWith('}')) {
      parts.push(raw);
    }
  }

  const assembled = `[${parts.join(',')}]`;
  subPayloadCache = { json: assembled, expiresAtMs: nowMs + SUB_CACHE_TTL_MS };
  return assembled;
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
  if (!user || user.sub_token !== payload.subToken) return null;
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
    const rawSubUrl = `${origin}/api/sub/${user.sub_token}`;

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

    if (!subToken || subToken.length < 16) {
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: buildHappHeaders({
          title: 'NULLGATE — EXPIRED',
          expiresAt: 0,
        }),
      });
    }

    const user = await c.env.DB.prepare('SELECT * FROM users WHERE sub_token = ?')
      .bind(subToken)
      .first<UserRow>();

    if (!user) {
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: buildHappHeaders({
          title: 'NULLGATE — EXPIRED',
          expiresAt: 0,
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

    if (user.is_banned === 1 || user.expires_at <= now) {
      return new Response('[]', {
        status: 200,
        headers: buildHappHeaders({
          title: 'NULLGATE — EXPIRED',
          expiresAt: user.expires_at,
        }),
      });
    }

    const payloadJson = await getFastHappPayload(c.env.DB);

    return new Response(payloadJson, {
      status: 200,
      headers: buildHappHeaders({
        title: 'NULLGATE VPN',
        expiresAt: user.expires_at,
        includeAnnounce: true,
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

    // Invalidate per-isolate subscription cache immediately after sync
    subPayloadCache = null;

    return c.json({
      success: true,
      replaced,
      synced_count: replaced ? validServers.length : 0,
      scanned_at: now,
    });
  });

  return router;
}
