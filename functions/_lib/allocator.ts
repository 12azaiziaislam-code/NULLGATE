import type { UserRow } from './types';

export const SERVERS_PER_SUBSCRIPTION = 30;
const MOBILE_FRIENDLY_PORTS = new Set([443, 80, 333, 9443, 10443]);
const BLOCKED_PROXY_PORTS = new Set([2053, 2083, 2087, 2096, 8443, 7443]);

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

// Keep Happ's Ping Check (`gstatic.com/generate_204`, `google.com/generate_204`) on 1-hop `proxy`
// (strictly ABOVE `geoip:ru -> direct`) so Happ never measures slow 2-hop ping or false `n/a`!
const GOOGLE_1HOP_PROXY_DOMAINS = [
  'domain:gstatic.com',
  'domain:google.com',
  'domain:googleusercontent.com',
  'domain:g.co',
];

// Low-latency European, Nordic & Eurasia egress regions prioritized for Russian users
const FAST_RU_EGRESS_COUNTRIES = new Set([
  'SE', 'FI', 'EE', 'LV', 'LT', 'DK', 'NO', 'DE', 'NL', 'PL',
  'CZ', 'AT', 'CH', 'FR', 'BE', 'LU', 'GB', 'IE', 'RO', 'BG',
  'SK', 'HU', 'ES', 'IT', 'PT', 'HR', 'SI', 'GR', 'MD', 'TR',
  'KZ', 'UA', 'US',
]);

const MAX_ALLOCATED_PING_MS = 900;

export interface CachedServerNode {
  id: string;
  address: string;
  checked_at: number;
  country_code: string;
  country_name: string;
  flag: string;
  remark: string;
  port: number;
  protocol: string;
  ping_ms: number;
  injected_xray_json: string;
  cluster_key: string;
  uuid_base: string;
  ru_nodes_passed: number;
  ru_mobile_passed: boolean;
  ru_xray_verified: boolean;
  network: string;
  google_gl: string;
  google_clean: boolean;
  relay_verified: boolean;
  subnet16: string;
  subnet24: string;
}

interface RawServerDbRow {
  id: string;
  address: string;
  checked_at: number;
  country_code: string;
  country_name: string;
  flag: string;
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
      `SELECT id, address, checked_at, country_code, country_name, flag, remark, port, protocol, ping_ms, raw_params_json, injected_xray_json
       FROM servers
       WHERE is_active = 1
       ORDER BY checked_at DESC, ping_ms ASC`
    )
    .all<RawServerDbRow>();

  const nodes: CachedServerNode[] = [];
  for (const r of rows.results ?? []) {
    const raw = (r.injected_xray_json || '').trim();
    if (!raw.startsWith('{') || !raw.endsWith('}')) continue;
    let clusterKey = r.id;
    let uuidBase = r.id;
    let ruNodesPassed = 1;
    let ruMobilePassed = true;
    let ruXrayVerified = false;
    let network = 'tcp';
    let xhttpMode = 'auto';
    let googleGl = '';
    let googleClean = false;
    let relayVerified = false;
    let subnet16 = '';
    let subnet24 = '';
    if (r.raw_params_json) {
      try {
        const rp = JSON.parse(r.raw_params_json) as {
          uuid?: string;
          publicKey?: string;
          ruNodesPassed?: number;
          ruMobilePassed?: number | boolean;
          ruXrayVerified?: boolean;
          scannerOrigin?: string;
          network?: string;
          xhttpMode?: string;
          googleGl?: string;
          googleClean?: boolean;
          relayVerified?: boolean;
          address?: string;
        };
        if (rp.uuid) {
          uuidBase = rp.uuid.toLowerCase();
          clusterKey = `${uuidBase}:${(rp.publicKey || '').slice(0, 12)}`;
        }
        if (typeof rp.ruNodesPassed === 'number') {
          ruNodesPassed = rp.ruNodesPassed;
        }
        if (typeof rp.ruMobilePassed === 'boolean') {
          ruMobilePassed = rp.ruMobilePassed;
        } else if (typeof rp.ruMobilePassed === 'number') {
          ruMobilePassed = rp.ruMobilePassed > 0;
        }
        if (rp.ruXrayVerified === true || rp.scannerOrigin === 'sourcecraft_ru') {
          ruXrayVerified = true;
        }
        if (typeof rp.network === 'string' && rp.network) {
          network = rp.network.toLowerCase();
        }
        if (typeof rp.xhttpMode === 'string' && rp.xhttpMode) {
          xhttpMode = rp.xhttpMode.toLowerCase();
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
        const ipSource = typeof rp.address === 'string' && rp.address ? rp.address : r.address;
        if (typeof ipSource === 'string' && /^\d+\.\d+\.\d+\.\d+$/.test(ipSource.trim())) {
          const parts = ipSource.trim().split('.');
          subnet16 = `${parts[0]}.${parts[1]}`;
          subnet24 = `${parts[0]}.${parts[1]}.${parts[2]}`;
        }
      } catch {
        // non-fatal
      }
    }
    // Exclude gRPC, XHTTP stream-up, plain TLS, Hysteria2 (0/3 on RU phone), and Cloudflare/proxy ports (2053/8443 = 0/3)
    const protoUpper = r.protocol.toUpperCase();
    const isReality = protoUpper.includes('REALITY');
    if (
      network === 'grpc' ||
      protoUpper.includes('GRPC') ||
      protoUpper.includes('HYSTERIA') ||
      (network === 'xhttp' && (xhttpMode === 'stream-up' || xhttpMode === 'stream-one')) ||
      !isReality ||
      BLOCKED_PROXY_PORTS.has(r.port)
    ) {
      continue;
    }
    nodes.push({
      id: r.id,
      address: (r.address || '').trim().toLowerCase(),
      checked_at: Number(r.checked_at) || 0,
      country_code: r.country_code,
      country_name: r.country_name,
      flag: r.flag || '🌐',
      remark: r.remark,
      port: r.port,
      protocol: r.protocol,
      ping_ms: r.ping_ms,
      injected_xray_json: raw,
      cluster_key: clusterKey,
      uuid_base: uuidBase,
      ru_nodes_passed: ruNodesPassed,
      ru_mobile_passed: ruMobilePassed,
      ru_xray_verified: ruXrayVerified,
      network,
      google_gl: googleGl,
      google_clean: googleClean,
      relay_verified: relayVerified,
      subnet16,
      subnet24,
    });
  }

  // Prioritize: Freshly verified (<4h -> 4-10h -> >10h) -> Russia-native Xray verified -> 4G-mobile verified
  // -> TCP REALITY / Hysteria2 Salamander before XHTTP -> Google-clean -> RU score -> mobile port -> lowest ping
  const nowSec = Math.floor(nowMs / 1000);
  const freshnessBucket = (ts: number): number => {
    const age = Math.max(0, nowSec - ts);
    if (age <= 4 * 3600) return 0;
    if (age <= 10 * 3600) return 1;
    return 2;
  };
  const transportRank = (n: CachedServerNode): number => {
    const p = n.protocol.toUpperCase();
    if (p.includes('HYSTERIA')) return 0;
    if (p.includes('REALITY') && n.network === 'tcp') return 0;
    if (p.includes('REALITY') && n.network === 'xhttp') return 1;
    return 2;
  };
  nodes.sort((a, b) => {
    const aFresh = freshnessBucket(a.checked_at);
    const bFresh = freshnessBucket(b.checked_at);
    if (aFresh !== bFresh) return aFresh - bFresh;
    if (a.ru_mobile_passed !== b.ru_mobile_passed) {
      return a.ru_mobile_passed ? -1 : 1;
    }
    if (a.ru_nodes_passed !== b.ru_nodes_passed) {
      return b.ru_nodes_passed - a.ru_nodes_passed;
    }
    const aTr = transportRank(a);
    const bTr = transportRank(b);
    if (aTr !== bTr) return aTr - bTr;
    if (a.google_clean !== b.google_clean) {
      return a.google_clean ? -1 : 1;
    }
    const aPort = MOBILE_FRIENDLY_PORTS.has(a.port) ? 0 : 1;
    const bPort = MOBILE_FRIENDLY_PORTS.has(b.port) ? 0 : 1;
    if (aPort !== bPort) return aPort - bPort;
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
  } else {
    // Filter out distant high-latency regions (Nigeria/Japan/Singapore) & >900ms laggy servers
    // whenever we have enough fast EU/Nordic/Eurasia servers to fill the user's subscription!
    const fastEu = fullPool.filter(
      (n) =>
        FAST_RU_EGRESS_COUNTRIES.has((n.country_code || '').toUpperCase()) &&
        n.ping_ms <= MAX_ALLOCATED_PING_MS
    );
    if (fastEu.length >= targetCount) {
      pool = fastEu;
    } else {
      const fastAny = fullPool.filter((n) => n.ping_ms <= MAX_ALLOCATED_PING_MS);
      if (fastAny.length >= targetCount) {
        pool = fastAny;
      }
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
  const pickedAddresses = new Set<string>();
  const pickedSubnets24 = new Set<string>();
  const uuidCounts = new Map<string, number>();
  const clusterCounts = new Map<string, number>();
  const maxRounds = Math.max(12, Math.ceil(targetCount / Math.max(1, countryGroups.length)) + 6);

  // Pass 1: strict max 1 server per upstream UUID, per /24 subnet, and per distinct server IP
  for (let round = 0; round < maxRounds && selected.length < targetCount; round++) {
    let addedInRound = false;
    for (let cIdx = 0; cIdx < countryGroups.length && selected.length < targetCount; cIdx++) {
      const grp = countryGroups[cIdx];
      const sliceLen = Math.min(grp.length, Math.max(6, Math.min(12, targetCount)));
      if (round >= sliceLen) continue;
      const pickIdx = (userSlot + cIdx + round) % sliceLen;
      const candidate = grp[pickIdx];
      const addrKey = candidate.address || candidate.id;
      const sub24 = candidate.subnet24;
      if (
        !pickedIds.has(candidate.id) &&
        !pickedAddresses.has(addrKey) &&
        (!sub24 || !pickedSubnets24.has(sub24)) &&
        (uuidCounts.get(candidate.uuid_base) ?? 0) < 1 &&
        (clusterCounts.get(candidate.cluster_key) ?? 0) < 1
      ) {
        pickedIds.add(candidate.id);
        pickedAddresses.add(addrKey);
        if (sub24) pickedSubnets24.add(sub24);
        uuidCounts.set(candidate.uuid_base, (uuidCounts.get(candidate.uuid_base) ?? 0) + 1);
        clusterCounts.set(candidate.cluster_key, (clusterCounts.get(candidate.cluster_key) ?? 0) + 1);
        selected.push(candidate);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
  }

  // Pass 2: relax gracefully if pool is smaller than targetCount (distinct IPs & /24 first, then cluster <= 2, then fallback)
  for (const stage of ['distinct_sub24', 'distinct_ip', 'cluster2', 'any'] as const) {
    if (selected.length >= targetCount) break;
    for (const node of pool) {
      if (selected.length >= targetCount) break;
      if (pickedIds.has(node.id)) continue;
      const addrKey = node.address || node.id;
      const sub24 = node.subnet24;
      if (stage === 'distinct_sub24' && (pickedAddresses.has(addrKey) || (sub24 && pickedSubnets24.has(sub24)))) continue;
      if (stage === 'distinct_ip' && pickedAddresses.has(addrKey)) continue;
      if (stage === 'cluster2' && (clusterCounts.get(node.cluster_key) ?? 0) >= 2) continue;
      pickedIds.add(node.id);
      pickedAddresses.add(addrKey);
      if (sub24) pickedSubnets24.add(sub24);
      uuidCounts.set(node.uuid_base, (uuidCounts.get(node.uuid_base) ?? 0) + 1);
      clusterCounts.set(node.cluster_key, (clusterCounts.get(node.cluster_key) ?? 0) + 1);
      selected.push(node);
    }
  }

  selected.sort((a, b) => {
    if (a.ru_mobile_passed !== b.ru_mobile_passed) {
      return a.ru_mobile_passed ? -1 : 1;
    }
    if (a.ru_nodes_passed !== b.ru_nodes_passed) {
      return b.ru_nodes_passed - a.ru_nodes_passed;
    }
    const aTr = a.protocol.toUpperCase().includes('HYSTERIA') || (a.protocol.toUpperCase().includes('REALITY') && a.network === 'tcp') ? 0 : 1;
    const bTr = b.protocol.toUpperCase().includes('HYSTERIA') || (b.protocol.toUpperCase().includes('REALITY') && b.network === 'tcp') ? 0 : 1;
    if (aTr !== bTr) return aTr - bTr;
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
 * 1) Clean sequential per-user remark (no duplicates like `Kazakhstan` x2 or gaps like `Sweden #5`!)
 * 2) Strict UDP/443 QUIC block ONLY on Gemini/AI domains (eliminates Android Gemini QUIC leaks)
 * 3) Explicit AI/Gemini routing -> `ai-proxy` (or `proxy` if native clean) ABOVE `geoip:ru -> direct`
 * 4) Explicit 1-hop `proxy` routing for `gstatic.com` / `google.com` so Happ's Ping Check ALWAYS
 *    measures true fast 1-hop latency without 2nd-hop inflation or false `n/a`!
 */
function enhanceServerConfigForGemini(
  node: CachedServerNode,
  cleanRemark: string,
  cleanRelayOutbounds: Array<{ id: string; clusterKey: string; subnet16: string; outbound: Record<string, unknown> }>,
  relaySlot: number
): string {
  try {
    const cfg = JSON.parse(node.injected_xray_json) as {
      remarks?: string;
      outbounds?: Array<Record<string, unknown>>;
      routing?: {
        domainMatcher?: string;
        domainStrategy?: string;
        rules?: Array<Record<string, unknown>>;
      };
    };
    cfg.remarks = cleanRemark;
    if (!Array.isArray(cfg.outbounds) || cfg.outbounds.length === 0) {
      return JSON.stringify(cfg);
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
        // Strip previous AI/Gemini or Google-1hop rules so we never duplicate them
        if (
          Array.isArray(rule.domain) &&
          (rule.domain.includes('domain:gemini.google.com') ||
            rule.domain.includes('domain:gstatic.com'))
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
        {
          type: 'field',
          domain: GOOGLE_1HOP_PROXY_DOMAINS,
          outboundTag: 'proxy',
        },
      ];

      // Place AI + Google-1hop rules right after bittorrent (and strictly BEFORE `geoip:ru -> direct`)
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
  // Strictly use VLESS/TCP/REALITY (never UDP Hysteria2) so dialerProxy TCP chaining is 100% stable!
  const cleanRelays: Array<{ id: string; clusterKey: string; subnet16: string; outbound: Record<string, unknown> }> = [];
  const seenRelayClusters = new Set<string>();
  const tcpGoogleClean = fullPool.filter(
    (c) => c.google_clean && !c.protocol.toUpperCase().includes('HYSTERIA')
  );
  const verifiedOnly = tcpGoogleClean.filter((c) => c.relay_verified);
  const baseClean = verifiedOnly.length >= 2 ? verifiedOnly : tcpGoogleClean;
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

  // Assign clean sequential per-user remarks (`🇸🇪 Sweden`, `🇸🇪 Sweden #2`, `🇰🇿 Kazakhstan`, `🇰🇿 Kazakhstan #2`)
  const perCountryCount = new Map<string, number>();
  const userSlot = fnv1aHash(`${user.id}:${Number(user.sub_salt) || 0}`);
  const enhanced = selected.map((s, idx) => {
    const cc = (s.country_code || 'XX').toUpperCase();
    const cnt = (perCountryCount.get(cc) ?? 0) + 1;
    perCountryCount.set(cc, cnt);
    const cleanRemark =
      cnt === 1 ? `${s.flag} ${s.country_name}` : `${s.flag} ${s.country_name} #${cnt}`;
    return enhanceServerConfigForGemini(s, cleanRemark, cleanRelays, userSlot + idx);
  });
  return `[${enhanced.join(',')}]`;
}
