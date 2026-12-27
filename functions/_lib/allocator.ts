import type { UserRow } from './types';

export const SERVERS_PER_SUBSCRIPTION = 30;
const MOBILE_FRIENDLY_PORTS = new Set([443, 8443, 2053, 2083, 2087, 2096]);

const AI_GEMINI_DOMAINS = [
  'domain:gemini.google.com',
  'domain:bard.google.com',
  'domain:aistudio.google.com',
  'domain:ai.google.dev',
  'domain:makersuite.google.com',
  'domain:generativelanguage.googleapis.com',
  'domain:alkalimakersuite-pa.clients6.google.com',
  'domain:robinfrontend-pa.googleapis.com',
  'domain:proactivebackend-pa.googleapis.com',
  'domain:geller-pa.googleapis.com',
  'domain:assistant-s3-pa.googleapis.com',
  'domain:scone-pa.clients6.google.com',
  'domain:waa-pa.clients6.google.com',
  'domain:notebooklm.google.com',
  'domain:labs.google',
  'domain:deepmind.google',
  'domain:jules.google.com',
  'domain:clients6.google.com',
  'domain:googleapis.com',
  'domain:google.com',
  'domain:gstatic.com',
  'domain:g.co',
  'domain:chatgpt.com',
  'domain:openai.com',
  'domain:oaistatic.com',
  'domain:oaiusercontent.com',
  'domain:claude.ai',
  'domain:anthropic.com',
  'domain:perplexity.ai',
  'domain:grok.com',
  'domain:x.ai',
  'domain:copilot.microsoft.com',
];

export interface CachedServerNode {
  id: string;
  country_code: string;
  country_name: string;
  remark: string;
  port: number;
  protocol: string;
  ping_ms: number;
  injected_xray_json: string;
  cluster_key: string;
  ru_nodes_passed: number;
  network: string;
  google_gl: string;
  google_clean: boolean;
  relay_verified: boolean;
  subnet16: string;
}

interface RawServerDbRow {
  id: string;
  country_code: string;
  country_name: string;
  remark: string;
  port: number;
  protocol: string;
  ping_ms: number;
  raw_params_json: string | null;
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
      `SELECT id, country_code, country_name, remark, port, protocol, ping_ms, raw_params_json, injected_xray_json
       FROM servers
       WHERE is_active = 1
       ORDER BY ping_ms ASC`
    )
    .all<RawServerDbRow>();

  const nodes: CachedServerNode[] = [];
  for (const r of rows.results ?? []) {
    const raw = (r.injected_xray_json || '').trim();
    if (!raw.startsWith('{') || !raw.endsWith('}')) continue;
    let clusterKey = r.id;
    let ruNodesPassed = 1;
    let network = 'tcp';
    let googleGl = '';
    let googleClean = false;
    let relayVerified = false;
    let subnet16 = '';
    if (r.raw_params_json) {
      try {
        const rp = JSON.parse(r.raw_params_json) as {
          uuid?: string;
          publicKey?: string;
          ruNodesPassed?: number;
          network?: string;
          googleGl?: string;
          googleClean?: boolean;
          relayVerified?: boolean;
          address?: string;
        };
        if (rp.uuid) {
          clusterKey = `${rp.uuid.toLowerCase()}:${(rp.publicKey || '').slice(0, 12)}`;
        }
        if (typeof rp.ruNodesPassed === 'number') {
          ruNodesPassed = rp.ruNodesPassed;
        }
        if (typeof rp.network === 'string' && rp.network) {
          network = rp.network.toLowerCase();
        }
        if (typeof rp.googleGl === 'string') {
          googleGl = rp.googleGl.toUpperCase();
        }
        if (typeof rp.googleClean === 'boolean') {
          googleClean = rp.googleClean;
        }
        if (typeof rp.relayVerified === 'boolean') {
          relayVerified = rp.relayVerified;
        }
        if (typeof rp.address === 'string' && /^\d+\.\d+\./.test(rp.address)) {
          subnet16 = rp.address.split('.').slice(0, 2).join('.');
        }
      } catch {
        // non-fatal
      }
    }
    nodes.push({
      id: r.id,
      country_code: r.country_code,
      country_name: r.country_name,
      remark: r.remark,
      port: r.port,
      protocol: r.protocol,
      ping_ms: r.ping_ms,
      injected_xray_json: raw,
      cluster_key: clusterKey,
      ru_nodes_passed: ruNodesPassed,
      network,
      google_gl: googleGl,
      google_clean: googleClean,
      relay_verified: relayVerified,
      subnet16,
    });
  }

  // Prioritize: native Google-clean GeoIP (1-hop Gemini) -> highest RU carrier score -> mobile port -> TCP REALITY -> lowest ping
  nodes.sort((a, b) => {
    if (a.google_clean !== b.google_clean) {
      return a.google_clean ? -1 : 1;
    }
    if (a.ru_nodes_passed !== b.ru_nodes_passed) {
      return b.ru_nodes_passed - a.ru_nodes_passed;
    }
    const aPort = MOBILE_FRIENDLY_PORTS.has(a.port) ? 0 : 1;
    const bPort = MOBILE_FRIENDLY_PORTS.has(b.port) ? 0 : 1;
    if (aPort !== bPort) return aPort - bPort;
    const aNet = a.network === 'tcp' ? 0 : a.network === 'grpc' ? 1 : 2;
    const bNet = b.network === 'tcp' ? 0 : b.network === 'grpc' ? 1 : 2;
    if (aNet !== bNet) return aNet - bNet;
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
 * Enforces anti-clone cluster diversity so one single upstream provider can never flood a user's list.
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
  const clusterCounts = new Map<string, number>();
  const maxRounds = Math.max(12, Math.ceil(targetCount / Math.max(1, countryGroups.length)) + 6);

  // Pass 1: strict max 1 server per upstream cluster/UUID so user gets maximum independent providers
  for (let round = 0; round < maxRounds && selected.length < targetCount; round++) {
    let addedInRound = false;
    for (let cIdx = 0; cIdx < countryGroups.length && selected.length < targetCount; cIdx++) {
      const grp = countryGroups[cIdx];
      const sliceLen = Math.min(grp.length, Math.max(10, targetCount));
      if (round >= sliceLen) continue;
      const pickIdx = (userSlot + cIdx + round) % sliceLen;
      const candidate = grp[pickIdx];
      if (!pickedIds.has(candidate.id) && (clusterCounts.get(candidate.cluster_key) ?? 0) < 1) {
        pickedIds.add(candidate.id);
        clusterCounts.set(candidate.cluster_key, (clusterCounts.get(candidate.cluster_key) ?? 0) + 1);
        selected.push(candidate);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
  }

  // Pass 2: if still under targetCount, allow up to 2 per cluster before general fallback
  for (const maxCluster of [2, 999]) {
    if (selected.length >= targetCount) break;
    for (const node of pool) {
      if (selected.length >= targetCount) break;
      if (pickedIds.has(node.id)) continue;
      if ((clusterCounts.get(node.cluster_key) ?? 0) >= maxCluster) continue;
      pickedIds.add(node.id);
      clusterCounts.set(node.cluster_key, (clusterCounts.get(node.cluster_key) ?? 0) + 1);
      selected.push(node);
    }
  }

  selected.sort((a, b) => {
    if (a.google_clean !== b.google_clean) {
      return a.google_clean ? -1 : 1;
    }
    return a.ping_ms - b.ping_ms;
  });
  return selected;
}

function extractProxyOutbound(rawXrayJson: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(rawXrayJson) as { outbounds?: Array<Record<string, unknown>> };
    const obs = parsed.outbounds;
    if (!Array.isArray(obs) || obs.length === 0) return null;
    const found = obs.find((o) => o && o.tag === 'proxy') ?? obs[0];
    return found ? (JSON.parse(JSON.stringify(found)) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Dynamically upgrades each server's Happ Xray JSON with:
 * 1) Strict UDP/443 QUIC block on Google/Gemini/AI domains (eliminates Android Gemini QUIC leaks)
 * 2) Explicit AI/Gemini routing rule placed ABOVE `geoip:ru -> direct` (prevents Russian GGC leaks)
 * 3) Zero-server-loss Smart AI-Hop (`dialerProxy: "proxy"`): if the primary server's IP is
 *    Google-internally tagged as `RU` (`!google_clean`), chains ONLY Gemini/AI domains through a
 *    live, verified `google_clean === true` relay from D1 while keeping YouTube/Telegram/Web 1-hop fast!
 */
function enhanceServerConfigForGemini(
  node: CachedServerNode,
  cleanRelayOutbounds: Array<{ id: string; clusterKey: string; subnet16: string; outbound: Record<string, unknown> }>,
  relaySlot: number
): string {
  try {
    const cfg = JSON.parse(node.injected_xray_json) as {
      outbounds?: Array<Record<string, unknown>>;
      routing?: {
        domainMatcher?: string;
        domainStrategy?: string;
        rules?: Array<Record<string, unknown>>;
      };
    };
    if (!Array.isArray(cfg.outbounds) || cfg.outbounds.length === 0) {
      return node.injected_xray_json;
    }

    // Remove any stale `ai-proxy` outbound before deciding whether to inject a fresh live one
    cfg.outbounds = cfg.outbounds.filter((o) => o && o.tag !== 'ai-proxy');

    let aiTargetTag = 'proxy';
    if (!node.google_clean && cleanRelayOutbounds.length > 0) {
      const eligible = cleanRelayOutbounds.filter(
        (r) =>
          r.id !== node.id &&
          r.clusterKey !== node.cluster_key &&
          (!node.subnet16 || r.subnet16 !== node.subnet16)
      );
      const pool = eligible.length > 0 ? eligible : cleanRelayOutbounds.filter((r) => r.id !== node.id);
      const chosen = (pool.length > 0 ? pool : cleanRelayOutbounds)[relaySlot % Math.max(1, pool.length || cleanRelayOutbounds.length)];
      const aiOb = JSON.parse(JSON.stringify(chosen.outbound)) as Record<string, unknown>;
      aiOb.tag = 'ai-proxy';
      const stream = (aiOb.streamSettings && typeof aiOb.streamSettings === 'object'
        ? { ...(aiOb.streamSettings as Record<string, unknown>) }
        : {}) as Record<string, unknown>;
      const sockopt = (stream.sockopt && typeof stream.sockopt === 'object'
        ? { ...(stream.sockopt as Record<string, unknown>) }
        : {}) as Record<string, unknown>;
      sockopt.dialerProxy = 'proxy';
      stream.sockopt = sockopt;
      aiOb.streamSettings = stream;
      cfg.outbounds.splice(1, 0, aiOb);
      aiTargetTag = 'ai-proxy';
    }

    if (cfg.routing && Array.isArray(cfg.routing.rules)) {
      const cleanedRules: Array<Record<string, unknown>> = [];
      for (const rule of cfg.routing.rules) {
        if (!rule || typeof rule !== 'object') continue;
        // Strip previous AI/Gemini rules so we never duplicate them
        if (
          Array.isArray(rule.domain) &&
          rule.domain.includes('domain:gemini.google.com')
        ) {
          continue;
        }
        // Remove `domain:mtalk.google.com` from `direct` push rule so no Google endpoint leaks RU IP
        if (
          rule.outboundTag === 'direct' &&
          Array.isArray(rule.domain) &&
          rule.domain.includes('domain:mtalk.google.com')
        ) {
          const filtered = rule.domain.filter((d) => d !== 'domain:mtalk.google.com');
          if (filtered.length > 0) {
            cleanedRules.push({ ...rule, domain: filtered });
          }
          continue;
        }
        cleanedRules.push(rule);
      }

      const aiRules: Array<Record<string, unknown>> = [
        {
          type: 'field',
          network: 'udp',
          port: '443',
          domain: AI_GEMINI_DOMAINS,
          outboundTag: 'block',
        },
        {
          type: 'field',
          domain: AI_GEMINI_DOMAINS,
          outboundTag: aiTargetTag,
        },
      ];

      // Place AI rules right after bittorrent (and strictly BEFORE `geoip:ru -> direct`)
      const btIdx = cleanedRules.findIndex(
        (r) => Array.isArray(r.protocol) && r.protocol.includes('bittorrent')
      );
      if (btIdx >= 0) {
        cleanedRules.splice(btIdx + 1, 0, ...aiRules);
      } else {
        cleanedRules.unshift(...aiRules);
      }
      cfg.routing.rules = cleanedRules;
    }

    return JSON.stringify(cfg);
  } catch {
    return node.injected_xray_json;
  }
}

export async function buildUserHappPayload(
  db: D1Database,
  user: Pick<UserRow, 'id' | 'server_limit' | 'preferred_countries' | 'sub_salt'>
): Promise<string> {
  const fullPool = await getActiveServerPool(db);
  const selected = await selectServersForUser(db, user);
  if (selected.length === 0) return '[]';

  // Collect top ultra-reliable Google-clean relay outbounds:
  // Strongly prefer `relay_verified === true` (live-tested 2-hop dialerProxy relays!),
  // then fast `VLESS / TCP / REALITY` Google-clean nodes with distinct clusters & subnets.
  const cleanRelays: Array<{ id: string; clusterKey: string; subnet16: string; outbound: Record<string, unknown> }> = [];
  const seenRelayClusters = new Set<string>();
  const verifiedOnly = fullPool.filter((c) => c.google_clean && c.relay_verified);
  const baseClean = verifiedOnly.length >= 2 ? verifiedOnly : fullPool.filter((c) => c.google_clean);
  const cleanPool = baseClean.sort((a, b) => {
    if (a.relay_verified !== b.relay_verified) return a.relay_verified ? -1 : 1;
    const aTcpRel = a.network === 'tcp' && a.protocol.toUpperCase().includes('REALITY') ? 0 : 1;
    const bTcpRel = b.network === 'tcp' && b.protocol.toUpperCase().includes('REALITY') ? 0 : 1;
    if (aTcpRel !== bTcpRel) return aTcpRel - bTcpRel;
    return a.ping_ms - b.ping_ms;
  });

  for (const cand of cleanPool) {
    if (seenRelayClusters.has(cand.cluster_key)) continue;
    const ob = extractProxyOutbound(cand.injected_xray_json);
    if (!ob) continue;
    seenRelayClusters.add(cand.cluster_key);
    cleanRelays.push({
      id: cand.id,
      clusterKey: cand.cluster_key,
      subnet16: cand.subnet16,
      outbound: ob,
    });
    if (cleanRelays.length >= 10) break;
  }

  const userSlot = fnv1aHash(`${user.id}:${Number(user.sub_salt) || 0}`);
  const enhanced = selected.map((s, idx) =>
    enhanceServerConfigForGemini(s, cleanRelays, userSlot + idx)
  );
  return `[${enhanced.join(',')}]`;
}
