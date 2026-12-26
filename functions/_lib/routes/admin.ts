import { Hono } from 'hono';
import { selectServersForUser } from '../allocator';
import {
  ADMIN_COOKIE_NAME,
  clearSessionCookie,
  fromBase64Utf8,
  generateActivationCode,
  generateCodeId,
  generateSubToken,
  generateUserId,
  getSessionCookie,
  nowUnix,
  setSessionCookie,
  signJwt,
  timingSafeEqual,
  toBase64Utf8,
  verifyJwt,
} from '../crypto';
import {
  buildOptimalHappSourceUrl,
  syncAllEdgeMirrors,
  triggerBackgroundGistSync,
} from '../gistMirror';
import { getEncryptedHappUrl } from '../happ';
import type {
  AdminSessionPayload,
  ChatMessageRow,
  Env,
  ServerRow,
  SourceEntry,
} from '../types';

const ADMIN_SESSION_TTL = 60 * 60 * 24; // 24 hours
const PLAN_1M_SECONDS = 2592000; // 30 days
const PLAN_3M_SECONDS = 7776000; // 90 days
const DEFAULT_GITHUB_REPO = '12azaiziaislam-code/NULLGATE';

function getGithubConfig(env: Env): { token: string; repo: string } {
  return {
    token: (env.GITHUB_TOKEN || env.GITHUB_PAT || '').trim(),
    repo: (env.GITHUB_REPO || DEFAULT_GITHUB_REPO).trim(),
  };
}

function csvEscape(value: string | number | null | undefined): string {
  const s = value == null ? '' : String(value);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function createAdminRoutes(): Hono<{ Bindings: Env }> {
  const router = new Hono<{ Bindings: Env }>();

  // --- Admin Auth ---
  router.post('/login', async (c) => {
    let body: { password?: string };
    try {
      body = await c.req.json<{ password?: string }>();
    } catch {
      return c.json({ error: 'Invalid JSON payload.' }, 400);
    }

    const password = (body.password || '').trim();
    if (!password || !c.env.ADMIN_PASSWORD || !timingSafeEqual(password, c.env.ADMIN_PASSWORD)) {
      return c.json({ error: 'Invalid admin password.' }, 401);
    }

    const jwt = await signJwt<AdminSessionPayload>(
      { role: 'admin' },
      c.env.JWT_SECRET,
      ADMIN_SESSION_TTL
    );
    setSessionCookie(c, ADMIN_COOKIE_NAME, jwt, ADMIN_SESSION_TTL);

    return c.json({ success: true });
  });

  router.post('/logout', (c) => {
    clearSessionCookie(c, ADMIN_COOKIE_NAME);
    return c.json({ success: true });
  });

  // Protect all subsequent /api/admin/* endpoints
  router.use('*', async (c, next) => {
    const token = getSessionCookie(c, ADMIN_COOKIE_NAME);
    if (!token) {
      return c.json({ error: 'Admin authentication required.' }, 401);
    }
    const payload = await verifyJwt<AdminSessionPayload>(token, c.env.JWT_SECRET);
    if (!payload || payload.role !== 'admin') {
      return c.json({ error: 'Invalid or expired admin session.' }, 401);
    }
    await next();
  });

  router.get('/me', (c) => {
    return c.json({ authenticated: true, role: 'admin', server_now: nowUnix() });
  });

  // --- Users Management ---
  // Automatically sync the Russia-unblocked Secret GitHub Gist mirror after any user mutation
  router.use('/users*', async (c, next) => {
    await next();
    if (c.req.method !== 'GET' && c.res.status < 400) {
      triggerBackgroundGistSync(c, c.env);
    }
  });

  const ALLOWED_TIERS = new Set(['standard', 'vip', 'trial', 'reseller']);

  function normalizeCountryList(input: unknown): string[] {
    if (!Array.isArray(input)) return [];
    return Array.from(
      new Set(
        input
          .map((x) => String(x || '').trim().toUpperCase())
          .filter((x) => /^[A-Z]{2}$/.test(x))
      )
    );
  }

  function parseStoredCountries(raw: string | null | undefined): string[] {
    if (!raw) return [];
    try {
      return normalizeCountryList(JSON.parse(raw));
    } catch {
      return [];
    }
  }

  function countUniqueIps24h(raw: string | null | undefined, now: number): number {
    if (!raw) return 0;
    const cutoff = now - 86400;
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return 0;
      const set = new Set<string>();
      for (const x of parsed) {
        if (x && typeof x.h === 'string' && typeof x.t === 'number' && x.t >= cutoff) {
          set.add(x.h);
        }
      }
      return set.size;
    } catch {
      return 0;
    }
  }

  router.get('/users', async (c) => {
    const now = nowUnix();
    const [rows, countryRows] = await Promise.all([
      c.env.DB.prepare(
        `SELECT
          u.id,
          u.sub_token,
          u.plan_type,
          u.expires_at,
          u.is_banned,
          u.ban_reason,
          u.bound_code_id,
          u.created_at,
          u.last_sub_fetch_at,
          COALESCE(u.server_limit, 30) AS server_limit,
          u.preferred_countries,
          u.happ_announce,
          COALESCE(u.sub_salt, 0) AS sub_salt,
          COALESCE(u.tier_tag, 'standard') AS tier_tag,
          u.admin_note,
          u.paused_remaining_seconds,
          COALESCE(u.sub_fetch_count, 0) AS sub_fetch_count,
          u.recent_ips_json,
          ac.code AS bound_code,
          ac.redeemed_at AS code_redeemed_at,
          ac.batch_label AS code_batch_label,
          (
            SELECT COUNT(*)
            FROM chat_messages cm
            WHERE cm.user_id = u.id AND cm.sender = 'user' AND cm.is_read = 0
          ) AS unread_count
        FROM users u
        LEFT JOIN activation_codes ac ON ac.id = u.bound_code_id
        ORDER BY u.created_at DESC`
      ).all<{
        id: string;
        sub_token: string;
        plan_type: string;
        expires_at: number;
        is_banned: number;
        ban_reason: string | null;
        bound_code_id: string | null;
        created_at: number;
        last_sub_fetch_at: number | null;
        server_limit: number;
        preferred_countries: string | null;
        happ_announce: string | null;
        sub_salt: number;
        tier_tag: string;
        admin_note: string | null;
        paused_remaining_seconds: number | null;
        sub_fetch_count: number;
        recent_ips_json: string | null;
        bound_code: string | null;
        code_redeemed_at: number | null;
        code_batch_label: string | null;
        unread_count: number;
      }>(),
      c.env.DB.prepare(
        `SELECT country_code, country_name, COUNT(*) AS count, MIN(ping_ms) AS min_ping_ms
         FROM servers
         WHERE is_active = 1
         GROUP BY country_code, country_name
         ORDER BY count DESC, min_ping_ms ASC`
      ).all<{
        country_code: string;
        country_name: string;
        count: number;
        min_ping_ms: number;
      }>(),
    ]);

    const users = (rows.results ?? []).map((u) => {
      const isPaused = u.paused_remaining_seconds != null;
      const status =
        u.is_banned === 1
          ? 'banned'
          : isPaused
            ? 'paused'
            : u.expires_at <= now
              ? 'expired'
              : 'active';
      const { recent_ips_json, ...rest } = u;
      return {
        ...rest,
        preferred_countries: parseStoredCountries(u.preferred_countries),
        unique_ips_24h: countUniqueIps24h(recent_ips_json, now),
        status,
      };
    });

    return c.json({
      server_now: now,
      users,
      available_countries: countryRows.results ?? [],
    });
  });

  // --- Instant Direct Account Provisioning (Zero ggsel friction for VIP / Trials / Direct Sales) ---
  router.post('/users/create', async (c) => {
    let body: {
      plan_type?: '1m' | '3m' | 'custom';
      days?: number;
      hours?: number;
      minutes?: number;
      server_limit?: number;
      preferred_countries?: string[];
      happ_announce?: string | null;
      tier_tag?: string;
      admin_note?: string | null;
    };
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON payload.' }, 400);
    }

    const now = nowUnix();
    const planType: '1m' | '3m' | 'custom' =
      body.plan_type === '1m' || body.plan_type === '3m' ? body.plan_type : 'custom';

    let durationSeconds = PLAN_1M_SECONDS;
    if (planType === '1m') durationSeconds = PLAN_1M_SECONDS;
    else if (planType === '3m') durationSeconds = PLAN_3M_SECONDS;
    else {
      const d = Math.max(0, Math.floor(Number(body.days) || 0));
      const h = Math.max(0, Math.floor(Number(body.hours) || 0));
      const m = Math.max(0, Math.floor(Number(body.minutes) || 0));
      durationSeconds = d * 86400 + h * 3600 + m * 60;
      if (durationSeconds < 60) durationSeconds = 86400; // default 1 day
    }

    const userId = generateUserId();
    const subToken = generateSubToken();
    const codeId = generateCodeId();
    const prefix = planType === '1m' ? 'NG1M' : planType === '3m' ? 'NG3M' : 'NGVIP';
    const loginCode = generateActivationCode(prefix);
    const expiresAt = now + durationSeconds;
    const serverLimit = Math.max(1, Math.min(150, Math.floor(Number(body.server_limit) || 30)));
    const cleanedCountries = normalizeCountryList(body.preferred_countries);
    const countriesJson = cleanedCountries.length > 0 ? JSON.stringify(cleanedCountries) : null;
    const announce = (body.happ_announce || '').trim().slice(0, 280) || null;
    const rawTier = String(body.tier_tag || 'standard').trim().toLowerCase();
    const tierTag = ALLOWED_TIERS.has(rawTier) ? rawTier : 'standard';
    const note = (body.admin_note || '').trim().slice(0, 500) || null;

    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO activation_codes
          (id, code, plan_type, duration_seconds, batch_label, status, redeemed_by_user_id, redeemed_at, created_at)
         VALUES (?, ?, ?, ?, 'admin-direct', 'redeemed', NULL, ?, ?)`
      ).bind(codeId, loginCode, planType, durationSeconds, now, now),
      c.env.DB.prepare(
        `INSERT INTO users
          (id, sub_token, plan_type, expires_at, is_banned, ban_reason, bound_code_id, created_at,
           server_limit, preferred_countries, happ_announce, sub_salt, tier_tag, admin_note)
         VALUES (?, ?, ?, ?, 0, NULL, ?, ?, ?, ?, ?, 0, ?, ?)`
      ).bind(
        userId,
        subToken,
        planType,
        expiresAt,
        codeId,
        now,
        serverLimit,
        countriesJson,
        announce,
        tierTag,
        note
      ),
      c.env.DB.prepare('UPDATE activation_codes SET redeemed_by_user_id = ? WHERE id = ?').bind(
        userId,
        codeId
      ),
    ]);

    const origin = new URL(c.req.url).origin;
    const relayRow = await c.env.DB.prepare(
      "SELECT value FROM settings WHERE key = 'sub_relay_url'"
    ).first<{ value: string }>();
    const relayBase = (relayRow?.value || '').trim().replace(/\/+$/, '');
    const subBase =
      relayBase && (relayBase.startsWith('https://') || relayBase.startsWith('http://'))
        ? relayBase
        : origin;
    await syncAllEdgeMirrors(c.env);
    const rawSubUrl = `${subBase}/api/sub/${subToken}`;
    const { happSourceUrl, primaryMirrorUrl } = await buildOptimalHappSourceUrl(
      c.env,
      rawSubUrl,
      subToken,
      tierTag
    );
    const encryptedHappUrl = await getEncryptedHappUrl(c.env, happSourceUrl);

    return c.json(
      {
        success: true,
        user_id: userId,
        bound_code: loginCode,
        sub_token: subToken,
        expires_at: expiresAt,
        raw_sub_url: primaryMirrorUrl || rawSubUrl,
        encrypted_happ_url: encryptedHappUrl,
      },
      201
    );
  });

  // --- Bulk Multi-User Command Engine (MUST come before /users/:id/*) ---
  router.post('/users/bulk', async (c) => {
    let body: {
      scope?: 'selected' | 'all' | 'active' | 'expired' | 'banned' | 'vip';
      user_ids?: string[];
      action?:
        | 'broadcast_chat'
        | 'set_announce'
        | 'set_server_limit'
        | 'adjust_duration'
        | 'set_tier'
        | 'shuffle_nodes'
        | 'ban'
        | 'unban'
        | 'freeze'
        | 'unfreeze'
        | 'delete';
      message?: string;
      happ_announce?: string | null;
      server_limit?: number;
      preferred_countries?: string[] | null;
      update_countries?: boolean;
      mode?: 'add' | 'subtract' | 'set_from_now';
      days?: number;
      hours?: number;
      minutes?: number;
      tier_tag?: string;
      ban_reason?: string | null;
    };

    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON payload.' }, 400);
    }

    const scope = body.scope || 'selected';
    const action = body.action;
    if (!action) {
      return c.json({ error: 'Missing bulk action.' }, 400);
    }

    const now = nowUnix();
    let targetRows: Array<{ id: string; expires_at: number }> = [];

    if (scope === 'selected') {
      const ids = Array.isArray(body.user_ids)
        ? Array.from(new Set(body.user_ids.map((id) => String(id).trim()).filter(Boolean)))
        : [];
      if (ids.length === 0) {
        return c.json({ error: 'Select at least one user.' }, 400);
      }
      // Fetch matching users in safe chunks
      for (let i = 0; i < ids.length; i += 60) {
        const chunk = ids.slice(i, i + 60);
        const placeholders = chunk.map(() => '?').join(',');
        const res = await c.env.DB.prepare(
          `SELECT id, expires_at FROM users WHERE id IN (${placeholders})`
        )
          .bind(...chunk)
          .all<{ id: string; expires_at: number }>();
        targetRows.push(...(res.results ?? []));
      }
    } else if (scope === 'all') {
      const res = await c.env.DB.prepare('SELECT id, expires_at FROM users').all<{
        id: string;
        expires_at: number;
      }>();
      targetRows = res.results ?? [];
    } else if (scope === 'active') {
      const res = await c.env.DB.prepare(
        'SELECT id, expires_at FROM users WHERE is_banned = 0 AND expires_at > ?'
      )
        .bind(now)
        .all<{ id: string; expires_at: number }>();
      targetRows = res.results ?? [];
    } else if (scope === 'expired') {
      const res = await c.env.DB.prepare(
        'SELECT id, expires_at FROM users WHERE is_banned = 0 AND expires_at <= ?'
      )
        .bind(now)
        .all<{ id: string; expires_at: number }>();
      targetRows = res.results ?? [];
    } else if (scope === 'banned') {
      const res = await c.env.DB.prepare(
        'SELECT id, expires_at FROM users WHERE is_banned = 1'
      ).all<{ id: string; expires_at: number }>();
      targetRows = res.results ?? [];
    } else if (scope === 'vip') {
      const res = await c.env.DB.prepare(
        "SELECT id, expires_at FROM users WHERE tier_tag = 'vip'"
      ).all<{ id: string; expires_at: number }>();
      targetRows = res.results ?? [];
    }

    if (targetRows.length === 0) {
      return c.json({ error: 'No matching users found for this target.' }, 400);
    }

    const stmts: D1PreparedStatement[] = [];

    if (action === 'broadcast_chat') {
      const text = (body.message || '').trim();
      if (!text) return c.json({ error: 'Broadcast message cannot be empty.' }, 400);
      if (text.length > 2000) return c.json({ error: 'Message too long (max 2000 chars).' }, 400);
      for (const u of targetRows) {
        stmts.push(
          c.env.DB.prepare(
            `INSERT INTO chat_messages (user_id, sender, message, is_read, created_at)
             VALUES (?, 'admin', ?, 0, ?)`
          ).bind(u.id, text, now)
        );
      }
    } else if (action === 'set_announce') {
      const announce = (body.happ_announce || '').trim().slice(0, 280) || null;
      for (const u of targetRows) {
        stmts.push(
          c.env.DB.prepare('UPDATE users SET happ_announce = ? WHERE id = ?').bind(announce, u.id)
        );
      }
    } else if (action === 'set_server_limit') {
      const limit = Math.max(1, Math.min(150, Math.floor(Number(body.server_limit) || 30)));
      const updateCountries = Boolean(body.update_countries);
      const countriesList = normalizeCountryList(body.preferred_countries);
      const countriesJson = countriesList.length > 0 ? JSON.stringify(countriesList) : null;
      for (const u of targetRows) {
        if (updateCountries) {
          stmts.push(
            c.env.DB.prepare(
              'UPDATE users SET server_limit = ?, preferred_countries = ? WHERE id = ?'
            ).bind(limit, countriesJson, u.id)
          );
        } else {
          stmts.push(
            c.env.DB.prepare('UPDATE users SET server_limit = ? WHERE id = ?').bind(limit, u.id)
          );
        }
      }
    } else if (action === 'adjust_duration') {
      const mode = body.mode || 'add';
      const days = Math.max(0, Math.floor(Number(body.days) || 0));
      const hours = Math.max(0, Math.floor(Number(body.hours) || 0));
      const minutes = Math.max(0, Math.floor(Number(body.minutes) || 0));
      const delta = days * 86400 + hours * 3600 + minutes * 60;
      if (delta <= 0 && mode !== 'set_from_now') {
        return c.json({ error: 'Duration must be greater than 0 minutes.' }, 400);
      }
      for (const u of targetRows) {
        let nextExp = u.expires_at;
        if (mode === 'add') nextExp = Math.max(now, u.expires_at) + delta;
        else if (mode === 'subtract') nextExp = Math.max(0, u.expires_at - delta);
        else nextExp = now + delta;
        stmts.push(
          c.env.DB.prepare('UPDATE users SET expires_at = ? WHERE id = ?').bind(nextExp, u.id)
        );
      }
    } else if (action === 'set_tier') {
      const tier = (body.tier_tag || 'standard').trim().toLowerCase();
      if (!ALLOWED_TIERS.has(tier)) {
        return c.json({ error: 'Invalid tier tag.' }, 400);
      }
      for (const u of targetRows) {
        stmts.push(c.env.DB.prepare('UPDATE users SET tier_tag = ? WHERE id = ?').bind(tier, u.id));
      }
    } else if (action === 'shuffle_nodes') {
      for (const u of targetRows) {
        stmts.push(
          c.env.DB.prepare(
            'UPDATE users SET sub_salt = COALESCE(sub_salt, 0) + 1 WHERE id = ?'
          ).bind(u.id)
        );
      }
    } else if (action === 'ban') {
      const reason = (body.ban_reason || '').trim().slice(0, 240) || null;
      for (const u of targetRows) {
        stmts.push(
          c.env.DB.prepare('UPDATE users SET is_banned = 1, ban_reason = ? WHERE id = ?').bind(
            reason,
            u.id
          )
        );
      }
    } else if (action === 'unban') {
      for (const u of targetRows) {
        stmts.push(
          c.env.DB.prepare('UPDATE users SET is_banned = 0, ban_reason = NULL WHERE id = ?').bind(
            u.id
          )
        );
      }
    } else if (action === 'freeze') {
      for (const u of targetRows) {
        const rem = Math.max(0, u.expires_at - now);
        stmts.push(
          c.env.DB.prepare(
            'UPDATE users SET paused_remaining_seconds = COALESCE(paused_remaining_seconds, ?) WHERE id = ?'
          ).bind(rem, u.id)
        );
      }
    } else if (action === 'unfreeze') {
      for (const u of targetRows) {
        stmts.push(
          c.env.DB.prepare(
            `UPDATE users
             SET expires_at = CASE WHEN paused_remaining_seconds IS NOT NULL THEN ? + paused_remaining_seconds ELSE expires_at END,
                 paused_remaining_seconds = NULL
             WHERE id = ?`
          ).bind(now, u.id)
        );
      }
    } else if (action === 'delete') {
      for (const u of targetRows) {
        stmts.push(
          c.env.DB.prepare(
            `UPDATE activation_codes
             SET status = 'revoked', redeemed_by_user_id = NULL
             WHERE redeemed_by_user_id = ?`
          ).bind(u.id),
          c.env.DB.prepare('DELETE FROM chat_messages WHERE user_id = ?').bind(u.id),
          c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(u.id)
        );
      }
    } else {
      return c.json({ error: 'Unsupported bulk action.' }, 400);
    }

    // Execute in safe chunks of 45 statements
    for (let i = 0; i < stmts.length; i += 45) {
      await c.env.DB.batch(stmts.slice(i, i + 45));
    }

    return c.json({
      success: true,
      action,
      affected: targetRows.length,
    });
  });

  // --- Per-User Advanced Controls (Quota, Country Lock, Happ Banner, Tier, CRM Note) ---
  router.patch('/users/:id/controls', async (c) => {
    const userId = c.req.param('id');
    let body: {
      server_limit?: number;
      preferred_countries?: string[] | null;
      happ_announce?: string | null;
      tier_tag?: string;
      admin_note?: string | null;
    };
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON payload.' }, 400);
    }

    const existing = await c.env.DB.prepare(
      'SELECT id, server_limit, preferred_countries, happ_announce, tier_tag, admin_note FROM users WHERE id = ?'
    )
      .bind(userId)
      .first<{
        id: string;
        server_limit: number | null;
        preferred_countries: string | null;
        happ_announce: string | null;
        tier_tag: string | null;
        admin_note: string | null;
      }>();

    if (!existing) {
      return c.json({ error: 'User not found.' }, 404);
    }

    const nextLimit =
      body.server_limit !== undefined
        ? Math.max(1, Math.min(150, Math.floor(Number(body.server_limit) || 30)))
        : existing.server_limit ?? 30;

    let nextCountries = existing.preferred_countries;
    if (body.preferred_countries !== undefined) {
      const cleaned = normalizeCountryList(body.preferred_countries);
      nextCountries = cleaned.length > 0 ? JSON.stringify(cleaned) : null;
    }

    const nextAnnounce =
      body.happ_announce !== undefined
        ? (body.happ_announce || '').trim().slice(0, 280) || null
        : existing.happ_announce;

    const rawTier =
      body.tier_tag !== undefined
        ? String(body.tier_tag || 'standard').trim().toLowerCase()
        : existing.tier_tag || 'standard';
    const nextTier = ALLOWED_TIERS.has(rawTier) ? rawTier : 'standard';

    const nextNote =
      body.admin_note !== undefined
        ? (body.admin_note || '').trim().slice(0, 500) || null
        : existing.admin_note;

    await c.env.DB.prepare(
      `UPDATE users
       SET server_limit = ?, preferred_countries = ?, happ_announce = ?, tier_tag = ?, admin_note = ?
       WHERE id = ?`
    )
      .bind(nextLimit, nextCountries, nextAnnounce, nextTier, nextNote, userId)
      .run();

    return c.json({
      success: true,
      id: userId,
      server_limit: nextLimit,
      preferred_countries: parseStoredCountries(nextCountries),
      happ_announce: nextAnnounce,
      tier_tag: nextTier,
      admin_note: nextNote,
    });
  });

  // Instant Node Shuffle (re-allocates a fresh cohort of servers on next Happ refresh)
  router.post('/users/:id/shuffle', async (c) => {
    const userId = c.req.param('id');
    const existing = await c.env.DB.prepare(
      'SELECT id, COALESCE(sub_salt, 0) AS sub_salt FROM users WHERE id = ?'
    )
      .bind(userId)
      .first<{ id: string; sub_salt: number }>();
    if (!existing) return c.json({ error: 'User not found.' }, 404);

    const nextSalt = (existing.sub_salt || 0) + 1;
    await c.env.DB.prepare('UPDATE users SET sub_salt = ? WHERE id = ?')
      .bind(nextSalt, userId)
      .run();

    return c.json({ success: true, id: userId, sub_salt: nextSalt });
  });

  // Rotate Subscription Token (instantly invalidates any leaked Happ link!)
  router.post('/users/:id/rotate-token', async (c) => {
    const userId = c.req.param('id');
    const existing = await c.env.DB.prepare('SELECT id, sub_token FROM users WHERE id = ?')
      .bind(userId)
      .first<{ id: string; sub_token: string }>();
    if (!existing) return c.json({ error: 'User not found.' }, 404);

    const nextToken = generateSubToken();
    await c.env.DB.prepare('UPDATE users SET sub_token = ? WHERE id = ?')
      .bind(nextToken, userId)
      .run();

    return c.json({ success: true, id: userId, sub_token: nextToken });
  });

  // Freeze / Resume Subscription (preserves exact remaining time down to the second!)
  router.post('/users/:id/freeze', async (c) => {
    const userId = c.req.param('id');
    const now = nowUnix();
    const user = await c.env.DB.prepare(
      'SELECT id, expires_at, paused_remaining_seconds FROM users WHERE id = ?'
    )
      .bind(userId)
      .first<{ id: string; expires_at: number; paused_remaining_seconds: number | null }>();
    if (!user) return c.json({ error: 'User not found.' }, 404);

    if (user.paused_remaining_seconds != null) {
      const nextExpires = now + Math.max(0, user.paused_remaining_seconds);
      await c.env.DB.prepare(
        'UPDATE users SET expires_at = ?, paused_remaining_seconds = NULL WHERE id = ?'
      )
        .bind(nextExpires, userId)
        .run();
      return c.json({
        success: true,
        id: userId,
        paused: false,
        expires_at: nextExpires,
        paused_remaining_seconds: null,
      });
    } else {
      const rem = Math.max(0, user.expires_at - now);
      await c.env.DB.prepare(
        'UPDATE users SET paused_remaining_seconds = ? WHERE id = ?'
      )
        .bind(rem, userId)
        .run();
      return c.json({
        success: true,
        id: userId,
        paused: true,
        expires_at: user.expires_at,
        paused_remaining_seconds: rem,
      });
    }
  });

  // Live Happ X-Ray Preview: see the EXACT servers, title, banner & encrypted link this user receives!
  router.get('/users/:id/preview-sub', async (c) => {
    const userId = c.req.param('id');
    const user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?')
      .bind(userId)
      .first<{
        id: string;
        sub_token: string;
        server_limit: number;
        preferred_countries: string | null;
        happ_announce: string | null;
        sub_salt: number;
        tier_tag: string;
        expires_at: number;
        is_banned: number;
        paused_remaining_seconds: number | null;
      }>();
    if (!user) return c.json({ error: 'User not found.' }, 404);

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

    const [servers, encryptedHappUrl] = await Promise.all([
      selectServersForUser(c.env.DB, user),
      getEncryptedHappUrl(c.env, happSourceUrl),
    ]);

    return c.json({
      user_id: user.id,
      happ_title: user.tier_tag === 'vip' ? 'NULLGATE VPN • VIP' : 'NULLGATE VPN',
      happ_announce:
        (user.happ_announce || '').trim() ||
        'Unlimited devices supported. Speed decreases as more devices connect simultaneously.',
      raw_sub_url: primaryMirrorUrl || rawSubUrl,
      encrypted_happ_url: encryptedHappUrl,
      server_count: servers.length,
      servers: servers.map((s) => ({
        id: s.id,
        country_code: s.country_code,
        country_name: s.country_name,
        remark: s.remark,
        port: s.port,
        protocol: s.protocol,
        ping_ms: s.ping_ms,
      })),
    });
  });

  router.patch('/users/:id/ban', async (c) => {
    const userId = c.req.param('id');
    let body: { is_banned?: boolean | number; ban_reason?: string | null };
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON payload.' }, 400);
    }

    const existing = await c.env.DB.prepare('SELECT id, is_banned FROM users WHERE id = ?')
      .bind(userId)
      .first<{ id: string; is_banned: number }>();
    if (!existing) {
      return c.json({ error: 'User not found.' }, 404);
    }

    const nextBan =
      body.is_banned === undefined
        ? existing.is_banned === 1
          ? 0
          : 1
        : body.is_banned
          ? 1
          : 0;
    const reason = nextBan === 1 ? (body.ban_reason || '').trim() || null : null;

    await c.env.DB.prepare('UPDATE users SET is_banned = ?, ban_reason = ? WHERE id = ?')
      .bind(nextBan, reason, userId)
      .run();

    return c.json({
      success: true,
      id: userId,
      is_banned: nextBan,
      ban_reason: reason,
    });
  });

  router.patch('/users/:id/duration', async (c) => {
    const userId = c.req.param('id');
    let body: {
      quick_plan?: '1m' | '3m';
      mode?: 'add' | 'subtract' | 'set_from_now';
      days?: number;
      hours?: number;
      minutes?: number;
    };

    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON payload.' }, 400);
    }

    const user = await c.env.DB.prepare(
      'SELECT id, plan_type, expires_at FROM users WHERE id = ?'
    )
      .bind(userId)
      .first<{ id: string; plan_type: string; expires_at: number }>();

    if (!user) {
      return c.json({ error: 'User not found.' }, 404);
    }

    const now = nowUnix();
    let newExpiresAt = user.expires_at;
    let newPlanType = user.plan_type;

    if (body.quick_plan === '1m' || body.quick_plan === '3m') {
      const addSeconds = body.quick_plan === '1m' ? PLAN_1M_SECONDS : PLAN_3M_SECONDS;
      const base = Math.max(now, user.expires_at);
      newExpiresAt = base + addSeconds;
      newPlanType = body.quick_plan;
    } else if (body.mode === 'add' || body.mode === 'subtract' || body.mode === 'set_from_now') {
      const days = Math.max(0, Math.floor(Number(body.days) || 0));
      const hours = Math.max(0, Math.floor(Number(body.hours) || 0));
      const minutes = Math.max(0, Math.floor(Number(body.minutes) || 0));
      const deltaSeconds = days * 86400 + hours * 3600 + minutes * 60;

      if (deltaSeconds <= 0 && body.mode !== 'set_from_now') {
        return c.json({ error: 'Duration must be greater than 0 minutes.' }, 400);
      }

      if (body.mode === 'add') {
        newExpiresAt = Math.max(now, user.expires_at) + deltaSeconds;
      } else if (body.mode === 'subtract') {
        newExpiresAt = Math.max(0, user.expires_at - deltaSeconds);
      } else {
        newExpiresAt = now + deltaSeconds;
      }
    } else {
      return c.json(
        { error: 'Provide either quick_plan ("1m"|"3m") or mode ("add"|"subtract"|"set_from_now").' },
        400
      );
    }

    await c.env.DB.prepare('UPDATE users SET expires_at = ?, plan_type = ? WHERE id = ?')
      .bind(newExpiresAt, newPlanType, userId)
      .run();

    return c.json({
      success: true,
      id: userId,
      plan_type: newPlanType,
      expires_at: newExpiresAt,
      server_now: now,
    });
  });

  router.delete('/users/:id', async (c) => {
    const userId = c.req.param('id');
    const existing = await c.env.DB.prepare('SELECT id FROM users WHERE id = ?')
      .bind(userId)
      .first<{ id: string }>();

    if (!existing) {
      return c.json({ error: 'User not found.' }, 404);
    }

    // Revoke bound code so it can never be reused, then delete user (cascades chat_messages)
    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE activation_codes
         SET status = 'revoked', redeemed_by_user_id = NULL
         WHERE redeemed_by_user_id = ?`
      ).bind(userId),
      c.env.DB.prepare('DELETE FROM chat_messages WHERE user_id = ?').bind(userId),
      c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(userId),
    ]);

    return c.json({ success: true, deleted_id: userId });
  });

  // --- Admin Live Chat (IMPORTANT: /chat/unread MUST come before /chat/:userId) ---
  router.get('/chat/unread', async (c) => {
    const rows = await c.env.DB.prepare(
      `SELECT user_id, COUNT(*) AS unread_count, MAX(created_at) AS last_message_at
       FROM chat_messages
       WHERE sender = 'user' AND is_read = 0
       GROUP BY user_id
       ORDER BY last_message_at DESC`
    ).all<{ user_id: string; unread_count: number; last_message_at: number }>();

    const byUser: Record<string, number> = {};
    let totalUnread = 0;
    for (const row of rows.results ?? []) {
      byUser[row.user_id] = row.unread_count;
      totalUnread += row.unread_count;
    }

    return c.json({
      total_unread: totalUnread,
      by_user: byUser,
      threads: rows.results ?? [],
    });
  });

  router.get('/chat/:userId', async (c) => {
    const userId = c.req.param('userId');
    const messages = await c.env.DB.prepare(
      `SELECT id, user_id, sender, message, is_read, created_at
       FROM chat_messages
       WHERE user_id = ?
       ORDER BY created_at ASC, id ASC
       LIMIT 300`
    )
      .bind(userId)
      .all<ChatMessageRow>();

    await c.env.DB.prepare(
      `UPDATE chat_messages
       SET is_read = 1
       WHERE user_id = ? AND sender = 'user' AND is_read = 0`
    )
      .bind(userId)
      .run();

    return c.json({
      user_id: userId,
      messages: messages.results ?? [],
    });
  });

  router.post('/chat/:userId', async (c) => {
    const userId = c.req.param('userId');
    const user = await c.env.DB.prepare('SELECT id FROM users WHERE id = ?')
      .bind(userId)
      .first<{ id: string }>();
    if (!user) {
      return c.json({ error: 'User not found.' }, 404);
    }

    let body: { message?: string };
    try {
      body = await c.req.json();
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
       VALUES (?, 'admin', ?, 0, ?)`
    )
      .bind(userId, text, now)
      .run();

    return c.json(
      {
        success: true,
        message: {
          id: res.meta?.last_row_id ?? 0,
          user_id: userId,
          sender: 'admin',
          message: text,
          is_read: 0,
          created_at: now,
        },
      },
      201
    );
  });

  // --- Smart Code Generator (ADMIN-ONLY BINDING VISIBILITY) ---
  router.get('/codes', async (c) => {
    const status = (c.req.query('status') || '').trim();
    const planType = (c.req.query('plan_type') || '').trim();
    const batchLabel = (c.req.query('batch_label') || '').trim();
    const search = (c.req.query('search') || '').trim();

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (status && ['available', 'redeemed', 'revoked'].includes(status)) {
      conditions.push('ac.status = ?');
      params.push(status);
    }
    if (planType && ['1m', '3m', 'custom'].includes(planType)) {
      conditions.push('ac.plan_type = ?');
      params.push(planType);
    }
    if (batchLabel) {
      conditions.push('ac.batch_label = ?');
      params.push(batchLabel);
    }
    if (search) {
      conditions.push('(ac.code LIKE ? OR ac.batch_label LIKE ? OR ac.redeemed_by_user_id LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT
        ac.id,
        ac.code,
        ac.plan_type,
        ac.duration_seconds,
        ac.batch_label,
        ac.status,
        ac.redeemed_by_user_id,
        ac.redeemed_at,
        ac.created_at,
        u.expires_at AS user_expires_at,
        u.is_banned AS user_is_banned
      FROM activation_codes ac
      LEFT JOIN users u ON u.id = ac.redeemed_by_user_id
      ${whereClause}
      ORDER BY ac.created_at DESC
      LIMIT 1000
    `;

    const [codesRes, summaryRes, batchesRes] = await Promise.all([
      c.env.DB.prepare(sql).bind(...params).all(),
      c.env.DB.prepare(
        `SELECT status, COUNT(*) AS count FROM activation_codes GROUP BY status`
      ).all<{ status: string; count: number }>(),
      c.env.DB.prepare(
        `SELECT DISTINCT batch_label FROM activation_codes WHERE batch_label IS NOT NULL AND batch_label != '' ORDER BY batch_label DESC LIMIT 50`
      ).all<{ batch_label: string }>(),
    ]);

    const counts: Record<string, number> = { available: 0, redeemed: 0, revoked: 0 };
    for (const r of summaryRes.results ?? []) {
      counts[r.status] = r.count;
    }

    return c.json({
      server_now: nowUnix(),
      counts,
      batches: (batchesRes.results ?? []).map((b) => b.batch_label),
      codes: codesRes.results ?? [],
    });
  });

  router.post('/codes/generate', async (c) => {
    let body: {
      plan_type?: '1m' | '3m' | 'custom';
      count?: number;
      custom_days?: number;
      custom_hours?: number;
      custom_minutes?: number;
      batch_label?: string;
      prefix?: string;
    };

    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON payload.' }, 400);
    }

    const planType = body.plan_type;
    if (!planType || !['1m', '3m', 'custom'].includes(planType)) {
      return c.json({ error: 'plan_type must be "1m", "3m", or "custom".' }, 400);
    }

    const count = Math.floor(Number(body.count) || 0);
    if (count < 1 || count > 500) {
      return c.json({ error: 'count must be between 1 and 500.' }, 400);
    }

    let durationSeconds = PLAN_1M_SECONDS;
    if (planType === '1m') {
      durationSeconds = PLAN_1M_SECONDS;
    } else if (planType === '3m') {
      durationSeconds = PLAN_3M_SECONDS;
    } else {
      const d = Math.max(0, Math.floor(Number(body.custom_days) || 0));
      const h = Math.max(0, Math.floor(Number(body.custom_hours) || 0));
      const m = Math.max(0, Math.floor(Number(body.custom_minutes) || 0));
      durationSeconds = d * 86400 + h * 3600 + m * 60;
      if (durationSeconds <= 0) {
        return c.json({ error: 'Custom plan duration must be greater than 0.' }, 400);
      }
    }

    const defaultPrefix = planType === '1m' ? 'NG1M' : planType === '3m' ? 'NG3M' : 'NGC';
    const prefix = (body.prefix || defaultPrefix).trim().toUpperCase();
    const now = nowUnix();
    const batchLabel =
      (body.batch_label || '').trim() ||
      `batch-${planType}-${new Date(now * 1000).toISOString().slice(0, 10)}`;

    const generated: Array<{
      id: string;
      code: string;
      plan_type: string;
      duration_seconds: number;
      batch_label: string;
      status: 'available';
      created_at: number;
    }> = [];
    const seen = new Set<string>();

    // Generate unique codes in memory first
    while (generated.length < count) {
      const code = generateActivationCode(prefix);
      if (seen.has(code)) continue;
      seen.add(code);
      generated.push({
        id: generateCodeId(),
        code,
        plan_type: planType,
        duration_seconds: durationSeconds,
        batch_label: batchLabel,
        status: 'available',
        created_at: now,
      });
    }

    // Insert in batches of 50 to stay well within D1 batch limits
    const CHUNK_SIZE = 50;
    for (let i = 0; i < generated.length; i += CHUNK_SIZE) {
      const chunk = generated.slice(i, i + CHUNK_SIZE);
      const stmts = chunk.map((item) =>
        c.env.DB.prepare(
          `INSERT INTO activation_codes (id, code, plan_type, duration_seconds, batch_label, status, created_at)
           VALUES (?, ?, ?, ?, ?, 'available', ?)`
        ).bind(
          item.id,
          item.code,
          item.plan_type,
          item.duration_seconds,
          item.batch_label,
          item.created_at
        )
      );
      await c.env.DB.batch(stmts);
    }

    return c.json(
      {
        success: true,
        count: generated.length,
        plan_type: planType,
        duration_seconds: durationSeconds,
        batch_label: batchLabel,
        codes: generated,
      },
      201
    );
  });

  router.get('/codes/export', async (c) => {
    const format = (c.req.query('format') || 'txt').toLowerCase() === 'csv' ? 'csv' : 'txt';
    const status = (c.req.query('status') || 'available').toLowerCase();
    const batchLabel = (c.req.query('batch_label') || '').trim();

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (status === 'available' || status === 'redeemed' || status === 'revoked') {
      conditions.push('status = ?');
      params.push(status);
    }
    if (batchLabel) {
      conditions.push('batch_label = ?');
      params.push(batchLabel);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await c.env.DB.prepare(
      `SELECT code, plan_type, duration_seconds, batch_label, status, redeemed_by_user_id, created_at
       FROM activation_codes
       ${whereClause}
       ORDER BY created_at DESC`
    )
      .bind(...params)
      .all<{
        code: string;
        plan_type: string;
        duration_seconds: number;
        batch_label: string | null;
        status: string;
        redeemed_by_user_id: string | null;
        created_at: number;
      }>();

    const list = rows.results ?? [];
    const stamp = new Date().toISOString().slice(0, 10);
    const safeBatch = batchLabel ? `-${batchLabel.replace(/[^a-zA-Z0-9_-]/g, '_')}` : '';

    if (format === 'csv') {
      const lines = [
        'code,plan_type,duration_seconds,batch_label,status,redeemed_by_user_id,created_at',
        ...list.map((r) =>
          [
            csvEscape(r.code),
            csvEscape(r.plan_type),
            csvEscape(r.duration_seconds),
            csvEscape(r.batch_label),
            csvEscape(r.status),
            csvEscape(r.redeemed_by_user_id),
            csvEscape(r.created_at),
          ].join(',')
        ),
      ];
      return new Response(lines.join('\r\n') + '\r\n', {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="nullgate-codes${safeBatch}-${stamp}.csv"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    // Plain newline-delimited TXT (exact format for instant ggsel upload)
    const txt = list.map((r) => r.code).join('\n') + (list.length > 0 ? '\n' : '');
    return new Response(txt, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="nullgate-codes${safeBatch}-${stamp}.txt"`,
        'Cache-Control': 'no-store',
      },
    });
  });

  router.delete('/codes/:id', async (c) => {
    const codeId = c.req.param('id');
    const row = await c.env.DB.prepare(
      'SELECT id, status, redeemed_by_user_id FROM activation_codes WHERE id = ?'
    )
      .bind(codeId)
      .first<{ id: string; status: string; redeemed_by_user_id: string | null }>();

    if (!row) {
      return c.json({ error: 'Activation code not found.' }, 404);
    }

    // Permanently delete available, revoked, or orphaned codes from D1
    if (row.status === 'available' || row.status === 'revoked' || !row.redeemed_by_user_id) {
      await c.env.DB.batch([
        c.env.DB.prepare('UPDATE users SET bound_code_id = NULL WHERE bound_code_id = ?').bind(
          codeId
        ),
        c.env.DB.prepare('DELETE FROM activation_codes WHERE id = ?').bind(codeId),
      ]);
      return c.json({ success: true, action: 'deleted', id: codeId });
    }

    // For a code actively bound to an existing user, revoke first (next delete removes it permanently)
    await c.env.DB.prepare("UPDATE activation_codes SET status = 'revoked' WHERE id = ?")
      .bind(codeId)
      .run();
    return c.json({ success: true, action: 'revoked', id: codeId });
  });

  // --- GitHub-Connected Sources Manager ---
  router.get('/sources', async (c) => {
    const { token, repo } = getGithubConfig(c.env);
    if (!token) {
      return c.json({ error: 'GITHUB_TOKEN is not configured on the server.' }, 500);
    }

    const ghHeaders = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'NULLGATE-Admin/1.0',
      'X-GitHub-Api-Version': '2022-11-28',
    };

    const [fileResp, runsResp] = await Promise.all([
      fetch(`https://api.github.com/repos/${repo}/contents/data/sources.json`, {
        headers: ghHeaders,
      }),
      fetch(
        `https://api.github.com/repos/${repo}/actions/workflows/auto-rotate.yml/runs?per_page=5`,
        { headers: ghHeaders }
      ).catch(() => null),
    ]);

    if (!fileResp.ok) {
      const errText = await fileResp.text();
      return c.json(
        {
          error: `Failed to fetch sources.json from GitHub (HTTP ${fileResp.status}).`,
          detail: errText.slice(0, 300),
        },
        502
      );
    }

    const fileData = (await fileResp.json()) as { content?: string; sha?: string };
    let sources: SourceEntry[] = [];
    try {
      const decoded = fromBase64Utf8(fileData.content || '');
      sources = JSON.parse(decoded) as SourceEntry[];
    } catch {
      return c.json({ error: 'Failed to parse data/sources.json from GitHub.' }, 502);
    }

    let workflowRuns: Array<{
      id: number;
      status: string;
      conclusion: string | null;
      event: string;
      created_at: string;
      updated_at: string;
      html_url: string;
    }> = [];
    let workflowAvailable = false;

    if (runsResp && runsResp.ok) {
      workflowAvailable = true;
      const runsData = (await runsResp.json()) as {
        workflow_runs?: typeof workflowRuns;
      };
      workflowRuns = (runsData.workflow_runs ?? []).map((r) => ({
        id: r.id,
        status: r.status,
        conclusion: r.conclusion,
        event: r.event,
        created_at: r.created_at,
        updated_at: r.updated_at,
        html_url: r.html_url,
      }));
    }

    return c.json({
      repo,
      sha: fileData.sha || '',
      sources,
      workflow_available: workflowAvailable,
      workflow_runs: workflowRuns,
    });
  });

  router.put('/sources', async (c) => {
    const { token, repo } = getGithubConfig(c.env);
    if (!token) {
      return c.json({ error: 'GITHUB_TOKEN is not configured on the server.' }, 500);
    }

    let body: { sources?: SourceEntry[]; commit_message?: string };
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON payload.' }, 400);
    }

    if (!Array.isArray(body.sources)) {
      return c.json({ error: 'sources must be an array.' }, 400);
    }

    const sanitized: SourceEntry[] = body.sources.map((s, idx) => ({
      id:
        (s.id || '')
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9-_]/g, '-') || `source-${idx + 1}`,
      name: (s.name || `Source #${idx + 1}`).trim(),
      url: (s.url || '').trim(),
      tier: s.tier === 'russia_priority' ? 'russia_priority' : 'global_pool',
      enabled: Boolean(s.enabled),
      priority: Number.isFinite(Number(s.priority)) ? Number(s.priority) : idx + 1,
      notes: (s.notes || '').trim(),
    }));

    for (const s of sanitized) {
      if (!s.url.startsWith('https://') && !s.url.startsWith('http://')) {
        return c.json({ error: `Invalid URL for source "${s.name}": must start with http(s)://` }, 400);
      }
    }

    sanitized.sort((a, b) => a.priority - b.priority);

    const ghHeaders = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'NULLGATE-Admin/1.0',
      'X-GitHub-Api-Version': '2022-11-28',
    };

    // Fetch latest SHA so PUT never suffers stale-SHA conflicts
    const currentResp = await fetch(
      `https://api.github.com/repos/${repo}/contents/data/sources.json`,
      { headers: ghHeaders }
    );
    if (!currentResp.ok) {
      return c.json(
        { error: `Failed to read current sources.json SHA (HTTP ${currentResp.status}).` },
        502
      );
    }
    const currentFile = (await currentResp.json()) as { sha: string };

    const formattedJson = JSON.stringify(sanitized, null, 2) + '\n';
    const commitMsg =
      (body.commit_message || '').trim() ||
      `chore(sources): update data/sources.json (${sanitized.filter((s) => s.enabled).length}/${sanitized.length} enabled)`;

    const putResp = await fetch(
      `https://api.github.com/repos/${repo}/contents/data/sources.json`,
      {
        method: 'PUT',
        headers: ghHeaders,
        body: JSON.stringify({
          message: commitMsg,
          content: toBase64Utf8(formattedJson),
          sha: currentFile.sha,
          branch: 'main',
        }),
      }
    );

    if (!putResp.ok) {
      const errText = await putResp.text();
      return c.json(
        {
          error: `GitHub rejected sources.json update (HTTP ${putResp.status}).`,
          detail: errText.slice(0, 300),
        },
        502
      );
    }

    const result = (await putResp.json()) as {
      content?: { sha?: string };
      commit?: { sha?: string; html_url?: string };
    };

    return c.json({
      success: true,
      sha: result.content?.sha || '',
      commit_sha: result.commit?.sha || '',
      commit_url: result.commit?.html_url || '',
      sources: sanitized,
    });
  });

  router.post('/sources/trigger-scan', async (c) => {
    const { token, repo } = getGithubConfig(c.env);
    if (!token) {
      return c.json({ error: 'GITHUB_TOKEN is not configured on the server.' }, 500);
    }

    const resp = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/auto-rotate.yml/dispatches`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'NULLGATE-Admin/1.0',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        body: JSON.stringify({
          ref: 'main',
          inputs: {
            reason: 'admin_manual_scan',
          },
        }),
      }
    );

    if (resp.status !== 204) {
      const detail = await resp.text();
      return c.json(
        {
          error: `Failed to trigger GitHub Actions scan (HTTP ${resp.status}). Ensure auto-rotate.yml is pushed to main and token has actions/workflow permissions.`,
          detail: detail.slice(0, 300),
        },
        502
      );
    }

    return c.json({
      success: true,
      message: 'Live Auto-Rotation scan dispatched on GitHub Actions.',
    });
  });

  // --- Verified Servers Inspector ---
  router.get('/servers', async (c) => {
    const rows = await c.env.DB.prepare(
      `SELECT * FROM servers ORDER BY is_active DESC, ping_ms ASC`
    ).all<ServerRow>();

    return c.json({
      count: (rows.results ?? []).length,
      servers: rows.results ?? [],
    });
  });

  router.delete('/servers/:id', async (c) => {
    const serverId = c.req.param('id');
    const res = await c.env.DB.prepare('DELETE FROM servers WHERE id = ?')
      .bind(serverId)
      .run();

    if ((res.meta?.changes ?? 0) === 0) {
      return c.json({ error: 'Server not found.' }, 404);
    }

    return c.json({ success: true, deleted_id: serverId });
  });

  // --- Platform Settings ---
  router.get('/settings', async (c) => {
    const rows = await c.env.DB.prepare(
      `SELECT key, value FROM settings
       WHERE key IN ('ggsel_url_1m', 'ggsel_url_3m', 'sub_relay_url', 'last_scan_at', 'last_scan_stats')`
    ).all<{ key: string; value: string }>();

    const map: Record<string, string> = {};
    for (const r of rows.results ?? []) {
      map[r.key] = r.value;
    }

    let lastScanStats: unknown = null;
    try {
      lastScanStats = map.last_scan_stats ? JSON.parse(map.last_scan_stats) : null;
    } catch {
      lastScanStats = null;
    }

    return c.json({
      ggsel_url_1m: map.ggsel_url_1m || 'https://ggsel.net/',
      ggsel_url_3m: map.ggsel_url_3m || 'https://ggsel.net/',
      sub_relay_url: map.sub_relay_url || '',
      last_scan_at: Number(map.last_scan_at || 0),
      last_scan_stats: lastScanStats,
    });
  });

  router.put('/settings', async (c) => {
    let body: { ggsel_url_1m?: string; ggsel_url_3m?: string; sub_relay_url?: string };
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON payload.' }, 400);
    }

    const updates: Array<[string, string]> = [];
    for (const key of ['ggsel_url_1m', 'ggsel_url_3m'] as const) {
      const val = body[key];
      if (val !== undefined) {
        const clean = val.trim();
        if (!clean.startsWith('https://') && !clean.startsWith('http://')) {
          return c.json({ error: `${key} must be a valid http(s) URL.` }, 400);
        }
        updates.push([key, clean]);
      }
    }

    if (body.sub_relay_url !== undefined) {
      const cleanRelay = body.sub_relay_url.trim().replace(/\/+$/, '');
      if (cleanRelay && !cleanRelay.startsWith('https://') && !cleanRelay.startsWith('http://')) {
        return c.json({ error: 'sub_relay_url must be a valid http(s) URL or empty.' }, 400);
      }
      updates.push(['sub_relay_url', cleanRelay]);
    }

    if (updates.length === 0) {
      return c.json({ error: 'No valid settings provided to update.' }, 400);
    }

    await c.env.DB.batch(
      updates.map(([k, v]) =>
        c.env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(k, v)
      )
    );

    return c.json({
      success: true,
      updated: Object.fromEntries(updates),
    });
  });

  return router;
}
