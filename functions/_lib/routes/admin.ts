import { Hono } from 'hono';
import {
  ADMIN_COOKIE_NAME,
  clearSessionCookie,
  fromBase64Utf8,
  generateActivationCode,
  generateCodeId,
  getSessionCookie,
  nowUnix,
  setSessionCookie,
  signJwt,
  timingSafeEqual,
  toBase64Utf8,
  verifyJwt,
} from '../crypto';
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
  router.get('/users', async (c) => {
    const now = nowUnix();
    const rows = await c.env.DB.prepare(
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
      bound_code: string | null;
      code_redeemed_at: number | null;
      code_batch_label: string | null;
      unread_count: number;
    }>();

    const users = (rows.results ?? []).map((u) => {
      const status =
        u.is_banned === 1 ? 'banned' : u.expires_at <= now ? 'expired' : 'active';
      return {
        ...u,
        status,
      };
    });

    return c.json({
      server_now: now,
      users,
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
       WHERE key IN ('ggsel_url_1m', 'ggsel_url_3m', 'last_scan_at', 'last_scan_stats')`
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
      last_scan_at: Number(map.last_scan_at || 0),
      last_scan_stats: lastScanStats,
    });
  });

  router.put('/settings', async (c) => {
    let body: { ggsel_url_1m?: string; ggsel_url_3m?: string };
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
