import { Hono } from 'hono';
import { buildUserHappPayload, invalidateActivePoolCache } from '../allocator';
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
  buildOptimalHappSourceUrl,
  getUserGistFallbackUrl,
  syncAllEdgeMirrors,
} from '../gistMirror';
import { getUserSourceCraftUrl } from '../sourcecraftMirror';
import {
  buildDefaultActiveAnnounce,
  buildExpiredNoticePayload,
  buildHappHeaders,
  buildStatusAnnounce,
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

async function hashIpShort(ip: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`ng_ip:${ip}`));
  return Array.from(new Uint8Array(digest).slice(0, 6), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('');
}

function mergeRecentIps(
  rawJson: string | null | undefined,
  ipHash: string,
  now: number
): string {
  const cutoff = now - 86400;
  let list: Array<{ h: string; t: number }> = [];
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        list = parsed.filter(
          (x) => x && typeof x.h === 'string' && typeof x.t === 'number' && x.t >= cutoff
        );
      }
    } catch {
      list = [];
    }
  }
  const existing = list.find((x) => x.h === ipHash);
  if (existing) existing.t = now;
  else list.push({ h: ipHash, t: now });
  list.sort((a, b) => b.t - a.t);
  return JSON.stringify(list.slice(0, 25));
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
        // Sync synchronously (~400ms) so the new user's SourceCraft link is 100% live before /profile loads!
        await syncAllEdgeMirrors(c.env);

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
    const { happSourceUrl, primaryMirrorUrl } = await buildOptimalHappSourceUrl(
      c.env,
      rawSubUrl,
      user.sub_token,
      user.tier_tag
    );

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
      getEncryptedHappUrl(c.env, happSourceUrl),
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
      raw_sub_url: primaryMirrorUrl || rawSubUrl,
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
          title: '⏳ NULLGATE | EXPIRED',
          expiresAt: 1,
          exhausted: true,
          supportUrl: renewUrl,
          customAnnounce: buildStatusAnnounce('invalid'),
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
          title: '⏳ NULLGATE | EXPIRED',
          expiresAt: 1,
          exhausted: true,
          supportUrl: renewUrl,
          customAnnounce: buildStatusAnnounce('invalid'),
        }),
      });
    }

    // Record fetch count + 24h privacy-hashed IP radar asynchronously so Happ never waits on D1 write
    const clientIp = (
      c.req.header('cf-connecting-ip') ||
      c.req.header('x-forwarded-for')?.split(',')[0] ||
      'unknown'
    ).trim();

    const updatePromise = (async () => {
      try {
        const ipHash = await hashIpShort(clientIp);
        const nextIpsJson = mergeRecentIps(user.recent_ips_json, ipHash, now);
        await c.env.DB.prepare(
          `UPDATE users
           SET last_sub_fetch_at = ?,
               sub_fetch_count = COALESCE(sub_fetch_count, 0) + 1,
               recent_ips_json = ?
           WHERE id = ?`
        )
          .bind(now, nextIpsJson, user.id)
          .run();
      } catch {
        // non-fatal telemetry write
      }
    })();

    if (c.executionCtx && typeof c.executionCtx.waitUntil === 'function') {
      c.executionCtx.waitUntil(updatePromise);
    }

    const fallbackUrl =
      (await getUserSourceCraftUrl(c.env, user.sub_token)) ||
      (await getUserGistFallbackUrl(c.env.DB, user.sub_token));

    if (user.is_banned === 1) {
      return new Response(buildExpiredNoticePayload('banned'), {
        status: 200,
        headers: buildHappHeaders({
          title: '🚫 NULLGATE | BLOCKED',
          expiresAt: user.expires_at,
          exhausted: true,
          supportUrl: renewUrl,
          fallbackUrl,
          customAnnounce: buildStatusAnnounce('banned', user.id),
        }),
      });
    }

    if (user.paused_remaining_seconds != null) {
      return new Response(buildExpiredNoticePayload('paused'), {
        status: 200,
        headers: buildHappHeaders({
          title: '❄️ NULLGATE | PAUSED',
          expiresAt: now + Math.max(0, Number(user.paused_remaining_seconds) || 0),
          exhausted: true,
          supportUrl: renewUrl,
          fallbackUrl,
          customAnnounce: buildStatusAnnounce('paused', user.id),
        }),
      });
    }

    if (user.expires_at <= now) {
      return new Response(buildExpiredNoticePayload('expired'), {
        status: 200,
        headers: buildHappHeaders({
          title: '⏳ NULLGATE | EXPIRED',
          expiresAt: user.expires_at,
          exhausted: true,
          supportUrl: renewUrl,
          fallbackUrl,
          customAnnounce: buildStatusAnnounce('expired', user.id),
        }),
      });
    }

    const payloadJson = await buildUserHappPayload(c.env.DB, user);
    const customAnnounce =
      (user.happ_announce || '').trim() ||
      buildDefaultActiveAnnounce(user.id, user.tier_tag);
    const subTitle = user.tier_tag === 'vip' ? '👑 NULLGATE VIP' : '🛡️ NULLGATE VPN';

    return new Response(payloadJson, {
      status: 200,
      headers: buildHappHeaders({
        title: subTitle,
        expiresAt: user.expires_at,
        includeAnnounce: true,
        customAnnounce,
        supportUrl: renewUrl,
        fallbackUrl,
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

      // Self-Healing Fresh Fleet:
      // Retain unverified nodes for at most 18 hours (while `health-prune.yml` every 20m and
      // `health-prune.yml` actively prunes dead + 0/3 TSPU-blocked nodes every 20 min and
      // refreshes `checked_at` on surviving nodes, so 30h retention lets genuinely stable
      // true-TLS servers accumulate cleanly without keeping broken nodes!
      const staleCutoff = now - 60 * 60 * 30;
      await c.env.DB.batch([
        c.env.DB.prepare('DELETE FROM servers WHERE checked_at < ?').bind(staleCutoff),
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

    // Invalidate per-isolate server pool cache & refresh Russia-native SourceCraft + Secret Gist mirrors
    invalidateActivePoolCache();
    const mirrors = await syncAllEdgeMirrors(c.env);

    return c.json({
      success: true,
      replaced,
      synced_count: replaced ? validServers.length : 0,
      scanned_at: now,
      sourcecraft_mirror: mirrors.sourcecraft,
      gist_mirror: mirrors.gist,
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
      `SELECT id, raw_params_json, injected_xray_json FROM servers WHERE is_active = 1 ORDER BY ping_ms ASC`
    ).all<{ id: string; raw_params_json: string | null; injected_xray_json: string }>();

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

    let body: {
      dead_ids?: string[];
      alive_ids?: string[];
      ru_xray_ok?: Array<{ id: string; ping_ms?: number }>;
    };
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON payload.' }, 400);
    }

    const deadIds = Array.isArray(body.dead_ids)
      ? body.dead_ids.map((id) => String(id).trim()).filter(Boolean)
      : [];
    const aliveIds = Array.isArray(body.alive_ids)
      ? body.alive_ids.map((id) => String(id).trim()).filter(Boolean)
      : [];
    const ruXrayOk = Array.isArray(body.ru_xray_ok)
      ? body.ru_xray_ok
          .filter((item) => item && typeof item.id === 'string' && item.id.trim())
          .map((item) => ({
            id: item.id.trim(),
            ping_ms:
              typeof item.ping_ms === 'number' && Number.isFinite(item.ping_ms)
                ? Math.max(10, Math.min(2500, Math.round(item.ping_ms)))
                : 0,
          }))
      : [];

    const CHUNK = 50;
    const now = nowUnix();

    if (deadIds.length > 0) {
      for (let i = 0; i < deadIds.length; i += CHUNK) {
        const chunk = deadIds.slice(i, i + CHUNK);
        const stmts = chunk.map((id) =>
          c.env.DB.prepare('DELETE FROM servers WHERE id = ?').bind(id)
        );
        await c.env.DB.batch(stmts);
      }
    }

    if (aliveIds.length > 0) {
      for (let i = 0; i < aliveIds.length; i += CHUNK) {
        const chunk = aliveIds.slice(i, i + CHUNK);
        const stmts = chunk.map((id) =>
          c.env.DB.prepare('UPDATE servers SET checked_at = ? WHERE id = ?').bind(now, id)
        );
        await c.env.DB.batch(stmts);
      }
    }

    // Russia-Native Live Xray Audit Stamp:
    // Marks every server proven working via REAL Xray 26 data tunneling from inside Russia
    // with `ruXrayVerified: true`, refreshes `checked_at`, and updates `ping_ms` to real RU latency!
    let ruStampedCount = 0;
    if (ruXrayOk.length > 0) {
      const existingRows = await c.env.DB.prepare(
        'SELECT id, raw_params_json, ping_ms FROM servers WHERE is_active = 1'
      ).all<{ id: string; raw_params_json: string | null; ping_ms: number }>();
      const rowById = new Map(
        (existingRows.results ?? []).map((r) => [r.id, r])
      );

      const updateStmts: D1PreparedStatement[] = [];
      for (const item of ruXrayOk) {
        const row = rowById.get(item.id);
        if (!row) continue;
        let rp: Record<string, unknown> = {};
        if (row.raw_params_json) {
          try {
            rp = JSON.parse(row.raw_params_json) as Record<string, unknown>;
          } catch {
            rp = {};
          }
        }
        rp.ruXrayVerified = true;
        rp.ruXrayCheckedAt = now;
        if (item.ping_ms > 0) {
          rp.ruXrayPingMs = item.ping_ms;
        }
        const nextPing = item.ping_ms > 0 ? item.ping_ms : row.ping_ms;
        updateStmts.push(
          c.env.DB.prepare(
            'UPDATE servers SET raw_params_json = ?, ping_ms = ?, checked_at = ? WHERE id = ?'
          ).bind(JSON.stringify(rp), nextPing, now, item.id)
        );
        ruStampedCount++;
      }

      for (let i = 0; i < updateStmts.length; i += CHUNK) {
        await c.env.DB.batch(updateStmts.slice(i, i + CHUNK));
      }
    }

    if (deadIds.length > 0 || aliveIds.length > 0 || ruStampedCount > 0) {
      invalidateActivePoolCache();
    }

    // Refresh Russia-native SourceCraft + Secret Gist mirrors on every prune/audit tick (also enforces newly expired users!)
    const mirrors = await syncAllEdgeMirrors(c.env);

    return c.json({
      success: true,
      pruned_count: deadIds.length,
      refreshed_count: aliveIds.length,
      ru_xray_stamped_count: ruStampedCount,
      sourcecraft_mirror: mirrors.sourcecraft,
      gist_mirror: mirrors.gist,
    });
  });

  return router;
}
