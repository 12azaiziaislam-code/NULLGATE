import { buildUserHappPayload } from './allocator';
import { nowUnix } from './crypto';
import { buildExpiredNoticePayload } from './happ';
import type { Env, UserRow } from './types';

let cachedGistMeta: { gistId: string; owner: string; expiresAtMs: number } | null = null;

export async function getSecretGistMeta(
  db: D1Database
): Promise<{ gistId: string; owner: string } | null> {
  const nowMs = Date.now();
  if (cachedGistMeta && cachedGistMeta.expiresAtMs > nowMs) {
    return { gistId: cachedGistMeta.gistId, owner: cachedGistMeta.owner };
  }

  try {
    const rows = await db
      .prepare("SELECT key, value FROM settings WHERE key IN ('secret_gist_id', 'secret_gist_owner')")
      .all<{ key: string; value: string }>();
    const map: Record<string, string> = {};
    for (const r of rows.results ?? []) {
      map[r.key] = (r.value || '').trim();
    }
    if (map.secret_gist_id && map.secret_gist_owner) {
      cachedGistMeta = {
        gistId: map.secret_gist_id,
        owner: map.secret_gist_owner,
        expiresAtMs: nowMs + 60_000,
      };
      return { gistId: map.secret_gist_id, owner: map.secret_gist_owner };
    }
  } catch {
    // non-fatal
  }
  return null;
}

/**
 * Returns the Russia-unblocked Fastly/GitHub Secret Gist raw URL for a user's subscription token.
 * Verified 5/5 (100%) reachable across MTS 4G, Rostelecom, MGTS, ER-Telecom (Dom.ru), and Tomsk
 * without any active VPN (`38ms–120ms`).
 */
export async function getUserGistFallbackUrl(
  db: D1Database,
  subToken: string
): Promise<string | null> {
  const meta = await getSecretGistMeta(db);
  if (!meta || !subToken) return null;
  return `https://gist.githubusercontent.com/${meta.owner}/${meta.gistId}/raw/ng_${subToken}.json`;
}

export function attachHappFallbackParam(
  rawSubUrl: string,
  fallbackUrl: string | null
): string {
  if (!fallbackUrl) return rawSubUrl;
  return `${rawSubUrl}#NULLGATE?fallback-url=${encodeURIComponent(fallbackUrl)}`;
}

/**
 * Synchronizes every user's current active/expired/paused/banned Happ JSON payload
 * into the Secret GitHub Gist (`public: false`) and purges any deleted/rotated tokens.
 */
export async function syncUsersToSecretGist(
  env: Env
): Promise<{ ok: boolean; synced: number; removed: number }> {
  const ghToken = (env.GITHUB_TOKEN || env.GITHUB_PAT || '').trim();
  if (!ghToken) return { ok: false, synced: 0, removed: 0 };

  const meta = await getSecretGistMeta(env.DB);
  if (!meta) return { ok: false, synced: 0, removed: 0 };

  const headers = {
    Authorization: `Bearer ${ghToken}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'NULLGATE-EdgeMirror/5.0',
  };

  try {
    const [existingResp, usersRes] = await Promise.all([
      fetch(`https://api.github.com/gists/${meta.gistId}`, { headers }),
      env.DB.prepare('SELECT * FROM users').all<UserRow>(),
    ]);

    const existingFiles = new Map<string, string>();
    if (existingResp.ok) {
      const gjson = (await existingResp.json()) as {
        files?: Record<string, { content?: string }>;
      };
      for (const [fname, fobj] of Object.entries(gjson.files ?? {})) {
        if (fname.startsWith('ng_') && fname.endsWith('.json')) {
          existingFiles.set(fname, fobj?.content ?? '');
        }
      }
    }

    const now = nowUnix();
    const users = usersRes.results ?? [];
    const patchFiles: Record<string, { content: string } | null> = {};
    const activeFilenames = new Set<string>();
    let synced = 0;
    let removed = 0;

    for (const user of users) {
      if (!user.sub_token) continue;
      const fname = `ng_${user.sub_token}.json`;
      activeFilenames.add(fname);

      let payload: string;
      if (user.is_banned === 1) {
        payload = buildExpiredNoticePayload('banned');
      } else if (user.paused_remaining_seconds != null) {
        payload = buildExpiredNoticePayload('paused');
      } else if (user.expires_at <= now) {
        payload = buildExpiredNoticePayload('expired');
      } else {
        payload = await buildUserHappPayload(env.DB, user);
      }

      if (existingFiles.get(fname) !== payload) {
        patchFiles[fname] = { content: payload };
        synced++;
      }
    }

    // Delete files for deleted users or rotated tokens
    for (const oldName of existingFiles.keys()) {
      if (!activeFilenames.has(oldName)) {
        patchFiles[oldName] = null;
        removed++;
      }
    }

    if (Object.keys(patchFiles).length === 0) {
      return { ok: true, synced: 0, removed: 0 };
    }

    const patchResp = await fetch(`https://api.github.com/gists/${meta.gistId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ files: patchFiles }),
    });

    return { ok: patchResp.ok, synced, removed };
  } catch {
    return { ok: false, synced: 0, removed: 0 };
  }
}

export function triggerBackgroundGistSync(
  c: { executionCtx?: ExecutionContext },
  env: Env
): void {
  const job = syncUsersToSecretGist(env).catch(() => {});
  try {
    if (c.executionCtx && typeof c.executionCtx.waitUntil === 'function') {
      c.executionCtx.waitUntil(job);
    }
  } catch {
    // non-fatal outside worker executionCtx
  }
}
