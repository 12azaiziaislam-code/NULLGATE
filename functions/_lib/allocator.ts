import type { UserRow } from './types';

export const SERVERS_PER_SUBSCRIPTION = 30;
const MOBILE_FRIENDLY_PORTS = new Set([443, 8443, 2053, 2083, 2087, 2096]);

export interface CachedServerNode {
  id: string;
  country_code: string;
  country_name: string;
  remark: string;
  port: number;
  protocol: string;
  ping_ms: number;
  injected_xray_json: string;
}

// Short-lived per-isolate cache of the active verified server pool (15s TTL)
let activePoolCache: { nodes: CachedServerNode[]; expiresAtMs: number } | null = null;
const POOL_CACHE_TTL_MS = 15_000;

export function invalidateActivePoolCache(): void {
  activePoolCache = null;
}

function fnv1aHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function parsePreferredCountries(raw: string | null | undefined): string[] {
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

export async function getActiveServerPool(db: D1Database): Promise<CachedServerNode[]> {
  const nowMs = Date.now();
  if (activePoolCache && activePoolCache.expiresAtMs > nowMs) {
    return activePoolCache.nodes;
  }

  const rows = await db
    .prepare(
      `SELECT id, country_code, country_name, remark, port, protocol, ping_ms, injected_xray_json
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

/**
 * Deterministic, per-user load-balanced server allocator shared by both
 * live Happ delivery (`/api/sub/:token`) and Admin Live Preview (`/api/admin/users/:id/preview-sub`).
 */
export async function selectServersForUser(
  db: D1Database,
  user: Pick<UserRow, 'id' | 'server_limit' | 'preferred_countries' | 'sub_salt'>
): Promise<CachedServerNode[]> {
  const fullPool = await getActiveServerPool(db);
  if (fullPool.length === 0) return [];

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

  const byCountry = new Map<string, CachedServerNode[]>();
  for (const node of pool) {
    const cc = (node.country_code || 'XX').toUpperCase();
    const list = byCountry.get(cc);
    if (list) list.push(node);
    else byCountry.set(cc, [node]);
  }

  const countryGroups = Array.from(byCountry.values()).sort(
    (a, b) => a[0].ping_ms - b[0].ping_ms
  );

  const salt = Number(user.sub_salt) || 0;
  const userSlot = fnv1aHash(`${user.id}:${salt}`);
  const selected: CachedServerNode[] = [];
  const pickedIds = new Set<string>();
  const maxRounds = Math.max(12, Math.ceil(targetCount / Math.max(1, countryGroups.length)) + 6);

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

  for (const node of pool) {
    if (selected.length >= targetCount) break;
    if (!pickedIds.has(node.id)) {
      pickedIds.add(node.id);
      selected.push(node);
    }
  }

  selected.sort((a, b) => a.ping_ms - b.ping_ms);
  return selected;
}

export async function buildUserHappPayload(
  db: D1Database,
  user: Pick<UserRow, 'id' | 'server_limit' | 'preferred_countries' | 'sub_salt'>
): Promise<string> {
  const selected = await selectServersForUser(db, user);
  if (selected.length === 0) return '[]';
  return `[${selected.map((s) => s.injected_xray_json.trim()).join(',')}]`;
}
