import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  Gauge,
  GitBranch,
  Globe2,
  Loader2,
  RefreshCw,
  Search,
  Server,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { CountryFlag, stripLeadingFlagEmoji } from '../../components/CountryFlag';
import { SpotlightCard } from '../../components/SpotlightCard';
import { adminApi, type AdminServer } from '../../lib/adminApi';
import { useI18n } from '../../lib/i18n';
import { useAdminT } from '../../lib/locales/adminDict';

function pingTone(ms: number): { text: string; bars: number; barColor: string } {
  if (ms <= 60) return { text: 'text-[#10B981]', bars: 4, barColor: 'bg-[#10B981]' };
  if (ms <= 120) return { text: 'text-[#06D6F2]', bars: 3, barColor: 'bg-[#06D6F2]' };
  if (ms <= 260) return { text: 'text-amber-300', bars: 2, barColor: 'bg-amber-400' };
  return { text: 'text-rose-400', bars: 1, barColor: 'bg-rose-400' };
}

function SignalMeter({ ms }: { ms: number }) {
  const { text, bars, barColor } = pingTone(ms);
  return (
    <div dir="ltr" className="inline-flex items-center gap-2">
      <span className="inline-flex items-end gap-[2px]" aria-hidden="true">
        {[1, 2, 3, 4].map((level) => (
          <span
            key={level}
            style={{ height: `${5 + level * 3}px` }}
            className={`w-[3px] rounded-full ${
              level <= bars ? barColor : 'bg-white/12'
            }`}
          />
        ))}
      </span>
      <span className={`font-mono-tech font-semibold ${text}`}>{ms} ms</span>
    </div>
  );
}

function ProtocolBadges({ protocol }: { protocol: string }) {
  const upper = protocol.toUpperCase();
  const isReality = upper.includes('REALITY');
  const hasFrag = upper.includes('FRAGMENT');
  const net = upper.includes('GRPC')
    ? 'GRPC'
    : upper.includes('WS')
      ? 'WS'
      : upper.includes('XHTTP')
        ? 'XHTTP'
        : 'TCP';

  return (
    <div dir="ltr" className="inline-flex flex-wrap items-center gap-1.5 font-mono-tech text-[10px]">
      <span
        className={`rounded-md border px-2 py-0.5 font-semibold ${
          isReality
            ? 'border-[#06D6F2]/30 bg-[#06D6F2]/10 text-[#7ef0ff]'
            : 'border-indigo-400/30 bg-indigo-400/10 text-indigo-200'
        }`}
      >
        {isReality ? 'REALITY' : 'TLS'}
      </span>
      <span className="rounded-md border border-white/[0.09] bg-white/[0.04] px-1.5 py-0.5 text-slate-200">
        {net}
      </span>
      {hasFrag && (
        <span className="inline-flex items-center gap-1 rounded-md border border-[#10B981]/25 bg-[#10B981]/10 px-1.5 py-0.5 text-[#6ee7b7]">
          <Shield className="h-2.5 w-2.5" />
          FRAG
        </span>
      )}
    </div>
  );
}

export function AdminServersPage() {
  const { refreshCounts } = useOutletContext<{ refreshCounts: () => void }>();
  const { localeTag, dir } = useI18n();
  const a = useAdminT();

  const [servers, setServers] = useState<AdminServer[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'specs' | 'json'>('specs');
  const [copiedJson, setCopiedJson] = useState(false);

  // Interactive Filters & Sort
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [protoFilter, setProtoFilter] = useState<'ALL' | 'REALITY' | 'TLS'>('ALL');
  const [sortBy, setSortBy] = useState<'ping' | 'country'>('ping');
  const [search, setSearch] = useState('');

  const formatTs = useCallback(
    (ts: number): string =>
      new Intl.DateTimeFormat(localeTag, {
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ts * 1000)),
    [localeTag]
  );

  const loadServers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getServers();
      setServers(res.servers);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadServers();
  }, [loadServers]);

  const countrySummaries = useMemo(() => {
    const map = new Map<
      string,
      { code: string; name: string; count: number; minPing: number }
    >();
    for (const s of servers) {
      const code = s.country_code.toUpperCase();
      const prev = map.get(code);
      if (!prev) {
        map.set(code, {
          code,
          name: s.country_name,
          count: 1,
          minPing: s.ping_ms,
        });
      } else {
        prev.count += 1;
        if (s.ping_ms < prev.minPing) prev.minPing = s.ping_ms;
      }
    }
    return Array.from(map.values()).sort((x, y) => x.minPing - y.minPing);
  }, [servers]);

  const metrics = useMemo(() => {
    const avgPing =
      servers.length > 0
        ? Math.round(servers.reduce((acc, s) => acc + s.ping_ms, 0) / servers.length)
        : null;
    const bestPing =
      servers.length > 0 ? Math.min(...servers.map((s) => s.ping_ms)) : null;
    const realityCount = servers.filter((s) =>
      s.protocol.toUpperCase().includes('REALITY')
    ).length;
    return {
      countries: countrySummaries.length,
      avgPing,
      bestPing,
      realityCount,
    };
  }, [servers, countrySummaries]);

  const filteredServers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = servers.filter((srv) => {
      if (countryFilter !== 'ALL' && srv.country_code.toUpperCase() !== countryFilter) {
        return false;
      }
      if (protoFilter === 'REALITY' && !srv.protocol.toUpperCase().includes('REALITY')) {
        return false;
      }
      if (protoFilter === 'TLS' && srv.protocol.toUpperCase().includes('REALITY')) {
        return false;
      }
      if (!q) return true;
      return (
        srv.country_name.toLowerCase().includes(q) ||
        srv.country_code.toLowerCase().includes(q) ||
        srv.remark.toLowerCase().includes(q) ||
        srv.address.toLowerCase().includes(q) ||
        (srv.source_name || '').toLowerCase().includes(q) ||
        srv.protocol.toLowerCase().includes(q)
      );
    });
    if (sortBy === 'country') {
      return [...list].sort(
        (x, y) =>
          x.country_name.localeCompare(y.country_name) || x.ping_ms - y.ping_ms
      );
    }
    return [...list].sort((x, y) => x.ping_ms - y.ping_ms);
  }, [servers, countryFilter, protoFilter, search, sortBy]);

  const selectedServer = useMemo(
    () => servers.find((s) => s.id === selectedId) || null,
    [servers, selectedId]
  );

  const parsedRawParams = useMemo(() => {
    if (!selectedServer) return {} as Record<string, unknown>;
    try {
      return JSON.parse(selectedServer.raw_params_json) as Record<string, unknown>;
    } catch {
      return {} as Record<string, unknown>;
    }
  }, [selectedServer]);

  const formattedXrayJson = useMemo(() => {
    if (!selectedServer) return '';
    try {
      return JSON.stringify(JSON.parse(selectedServer.injected_xray_json), null, 2);
    } catch {
      return selectedServer.injected_xray_json;
    }
  }, [selectedServer]);

  const handleCopyJson = async () => {
    if (!formattedXrayJson) return;
    await navigator.clipboard.writeText(formattedXrayJson);
    setCopiedJson(true);
    window.setTimeout(() => setCopiedJson(false), 2000);
  };

  const handleDelete = async (id: string) => {
    await adminApi.deleteServer(id);
    if (selectedId === id) {
      setSelectedId(null);
      setDrawerOpen(false);
    }
    await loadServers();
    refreshCounts();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {a.servers.title}
          </h1>
          <p className="mt-1 text-xs text-slate-300 sm:text-sm">{a.servers.subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          {selectedServer && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="btn-tactical inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold"
            >
              <CountryFlag code={selectedServer.country_code} size="xs" />
              <span>{a.servers.showDetails}</span>
            </button>
          )}

          <button
            type="button"
            onClick={loadServers}
            title={a.common.refresh}
            className="btn-secondary inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-slate-300 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{a.common.refresh}</span>
          </button>
        </div>
      </div>

      {/* Unified Architectural Telemetry KPI Bar */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-400/18 bg-white/[0.07] lg:grid-cols-4">
        {[
          {
            label: a.servers.kpiNodes,
            val: String(servers.length),
            sub: `${metrics.realityCount} REALITY`,
            icon: Server,
            accent: 'text-[#06D6F2]',
            iconColor: 'text-[#06D6F2]',
          },
          {
            label: a.servers.kpiCountries,
            val: String(metrics.countries),
            sub: countrySummaries.slice(0, 4).map((c) => c.code).join(' · ') || '—',
            icon: Globe2,
            accent: 'text-white',
            iconColor: 'text-slate-200',
          },
          {
            label: a.servers.kpiAvgPing,
            val: metrics.avgPing ? `${metrics.avgPing} ms` : '—',
            sub: metrics.bestPing ? `min ${metrics.bestPing} ms (RU)` : '—',
            icon: Gauge,
            accent: 'text-[#10B981]',
            iconColor: 'text-[#10B981]',
          },
          {
            label: a.servers.kpiProtection,
            val: 'REALITY + Frag',
            sub: 'Finalmask 10–20B • TLS',
            icon: ShieldCheck,
            accent: 'text-zinc-100',
            iconColor: 'text-[#06D6F2]',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <SpotlightCard key={card.label} className="p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[11px] font-medium text-slate-300">
                  {card.label}
                </span>
                <Icon className={`h-4 w-4 shrink-0 ${card.iconColor}`} />
              </div>
              <div
                dir="ltr"
                className={`font-mono-tech mt-3 truncate text-2xl font-semibold tracking-tight sm:text-[26px] ${card.accent}`}
              >
                {card.val}
              </div>
              <div dir="ltr" className="font-mono-tech mt-1.5 truncate text-[10px] text-slate-400">
                {card.sub}
              </div>
            </SpotlightCard>
          );
        })}
      </div>

      {/* Interactive Country Flag Filter Ribbon (Real Vector SVG Flags!) */}
      {countrySummaries.length > 0 && (
        <div className="space-y-3">
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCountryFilter('ALL')}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                countryFilter === 'ALL'
                  ? 'border-[#06D6F2]/45 bg-[#06D6F2]/12 text-white'
                  : 'border-slate-400/16 bg-[#121C33] text-slate-300 hover:border-white/20 hover:text-zinc-200'
              }`}
            >
              <Globe2 className="h-3.5 w-3.5 text-[#06D6F2]" />
              <span>{a.servers.allCountries}</span>
              <span dir="ltr" className="font-mono-tech rounded bg-white/[0.08] px-1.5 py-0.5 text-[10px] text-zinc-200">
                {servers.length}
              </span>
            </button>

            {countrySummaries.map((c) => {
              const active = countryFilter === c.code;
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => setCountryFilter(active ? 'ALL' : c.code)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'border-[#06D6F2]/50 bg-[#06D6F2]/14 text-white'
                      : 'border-slate-400/16 bg-[#121C33] text-slate-200 hover:border-white/20 hover:bg-[#101622]'
                  }`}
                >
                  <CountryFlag code={c.code} name={c.name} size="xs" />
                  <span>{c.name}</span>
                  <span dir="ltr" className="font-mono-tech text-[10px] text-[#10B981]">
                    {c.minPing}ms
                  </span>
                  <span dir="ltr" className="font-mono-tech rounded bg-white/[0.07] px-1.5 py-0.5 text-[10px] text-slate-300">
                    {c.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search, Protocol & Sort Toolbar */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-slate-400/16 bg-[#121C33] p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute top-1/2 start-3.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={a.servers.searchPlaceholder}
                className="font-mono-tech w-full rounded-lg border border-slate-400/16 bg-[#0B1120] py-2 ps-9 pe-8 text-xs text-white placeholder:text-zinc-600 focus:border-[#06D6F2]/45 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute top-1/2 end-2.5 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-400/16 bg-[#0B1120] p-0.5 font-mono-tech text-[11px]">
                {(['ALL', 'REALITY', 'TLS'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setProtoFilter(mode)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                      protoFilter === mode
                        ? 'bg-white/[0.1] text-white'
                        : 'text-slate-400 hover:text-zinc-200'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setSortBy((s) => (s === 'ping' ? 'country' : 'ping'))}
                className="btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
              >
                <ArrowUpDown className="h-3.5 w-3.5 text-slate-300" />
                <span>{sortBy === 'ping' ? a.servers.sortPing : a.servers.sortCountry}</span>
              </button>

              <span className="font-mono-tech text-[11px] text-slate-400">
                {a.servers.showing}{' '}
                <strong className="text-zinc-200">{filteredServers.length}</strong> /{' '}
                {servers.length}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Verified Servers Table */}
      <div className="overflow-hidden rounded-xl border border-slate-400/18 bg-[#121C33]">
        {loading ? (
          <div className="py-16 text-center">
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#06D6F2]" />
          </div>
        ) : servers.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.03] text-slate-300">
              <Server className="h-5 w-5" />
            </div>
            <h3 className="font-display mt-4 text-base font-semibold text-white">
              {a.servers.emptyTitle}
            </h3>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-300">
              {a.servers.emptyDesc}
            </p>
            <Link
              to="/admin/sources"
              className="btn-tactical mt-5 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold"
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span>{a.servers.emptyCta}</span>
              <ArrowRight className={`h-3.5 w-3.5 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-start text-xs">
              <thead>
                <tr className="border-b border-slate-400/16 bg-[#17233D] font-mono-tech text-[10px] tracking-[0.12em] text-slate-400 uppercase">
                  <th className="px-4 py-3 text-start">{a.servers.colCountry}</th>
                  <th className="px-4 py-3 text-start">{a.servers.colProtocol}</th>
                  <th className="px-4 py-3 text-start">{a.servers.colPing}</th>
                  <th className="px-4 py-3 text-start">{a.servers.colRu}</th>
                  <th className="px-4 py-3 text-start">{a.servers.colGemini}</th>
                  <th className="px-4 py-3 text-start">{a.servers.colSource}</th>
                  <th className="px-4 py-3 text-start">{a.servers.colChecked}</th>
                  <th className="px-4 py-3 text-end">{a.servers.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredServers.map((srv) => {
                  const isSelected = srv.id === selectedId;
                  const cleanTitle =
                    stripLeadingFlagEmoji(srv.remark) || srv.country_name;
                  return (
                    <tr
                      key={srv.id}
                      onClick={() => {
                        setSelectedId(srv.id);
                        setDrawerOpen(true);
                      }}
                      className={`cursor-pointer transition ${
                        isSelected
                          ? 'bg-[#06D6F2]/[0.07]'
                          : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <CountryFlag
                            code={srv.country_code}
                            name={srv.country_name}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="font-display flex items-center gap-2 font-semibold text-white">
                              <span className="truncate">{cleanTitle}</span>
                              <span
                                dir="ltr"
                                className="font-mono-tech rounded bg-white/[0.06] px-1.5 py-0.5 text-[9px] font-medium text-slate-300"
                              >
                                {srv.country_code}
                              </span>
                            </div>
                            <div
                              dir="ltr"
                              className="font-mono-tech mt-0.5 text-[11px] text-slate-400"
                            >
                              {srv.address}:{srv.port}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <ProtocolBadges protocol={srv.protocol} />
                      </td>
                      <td className="px-4 py-3.5">
                        <SignalMeter ms={srv.ping_ms} />
                      </td>
                      <td className="px-4 py-3.5">
                        {srv.ru_verified === 1 ? (
                          <span
                            dir="ltr"
                            className="font-mono-tech inline-flex items-center gap-1 rounded-md border border-[#10B981]/25 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-semibold text-[#6ee7b7]"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            RU OK
                          </span>
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {srv.gemini_verified === 1 ? (
                          <span
                            dir="ltr"
                            className="font-mono-tech inline-flex items-center gap-1 rounded-md border border-[#06D6F2]/25 bg-[#06D6F2]/10 px-2 py-0.5 text-[10px] font-semibold text-[#7ef0ff]"
                          >
                            <Sparkles className="h-3 w-3" />
                            200 OK
                          </span>
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-300">
                        <span className="block max-w-[165px] truncate">
                          {srv.source_name || '—'}
                        </span>
                      </td>
                      <td className="font-mono-tech px-4 py-3.5 text-[11px] text-slate-300">
                        {formatTs(srv.checked_at)}
                      </td>
                      <td className="px-4 py-3.5 text-end" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedId(srv.id);
                              setDrawerOpen(true);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:border-[#06D6F2]/40 hover:bg-[#06D6F2]/10 hover:text-white"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#06D6F2]" />
                            <span>{a.servers.inspect}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(srv.id)}
                            title={a.common.delete}
                            className="cursor-pointer rounded-lg border border-white/[0.09] bg-white/[0.03] p-1.5 text-rose-400 transition hover:border-rose-500/40 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inspect Details Slide-over Drawer */}
      {drawerOpen && selectedServer && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-2xl flex-col border-s border-white/[0.1] bg-[#121C33] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-400/16 bg-[#17233D] px-6 py-4">
              <div className="flex items-center gap-3.5">
                <CountryFlag
                  code={selectedServer.country_code}
                  name={selectedServer.country_name}
                  size="lg"
                />
                <div>
                  <h3 className="font-display text-base font-semibold text-white">
                    {stripLeadingFlagEmoji(selectedServer.remark) ||
                      selectedServer.country_name}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <ProtocolBadges protocol={selectedServer.protocol} />
                    <SignalMeter ms={selectedServer.ping_ms} />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-300 hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 border-b border-slate-400/15 bg-[#0B1120] px-6 py-2.5">
              <button
                type="button"
                onClick={() => setDrawerTab('specs')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                  drawerTab === 'specs'
                    ? 'bg-white/[0.1] text-white'
                    : 'text-slate-300 hover:text-zinc-200'
                }`}
              >
                <Shield className="h-3.5 w-3.5 text-[#06D6F2]" />
                <span>{a.servers.tabSpecs}</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('json')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                  drawerTab === 'json'
                    ? 'bg-white/[0.1] text-white'
                    : 'text-slate-300 hover:text-zinc-200'
                }`}
              >
                <Code2 className="h-3.5 w-3.5 text-[#10B981]" />
                <span>{a.servers.tabJson}</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {drawerTab === 'specs' ? (
                <div className="space-y-5">
                  <div className="grid gap-px overflow-hidden rounded-xl border border-slate-400/16 bg-white/[0.07] sm:grid-cols-2">
                    {[
                      { label: a.servers.specAddress, value: selectedServer.address },
                      { label: a.servers.specPort, value: String(selectedServer.port) },
                      { label: a.servers.specSni, value: String(parsedRawParams.sni || '—') },
                      { label: a.servers.specFp, value: String(parsedRawParams.fingerprint || 'firefox') },
                      { label: a.servers.specFlow, value: String(parsedRawParams.flow || 'none') },
                      { label: a.servers.specSid, value: String(parsedRawParams.shortId || '—') },
                      { label: a.servers.specExit, value: String(parsedRawParams.exitIp || selectedServer.country_name) },
                      { label: a.servers.specSource, value: selectedServer.source_name || '—' },
                    ].map((row) => (
                      <div key={row.label} className="bg-[#121C33] p-3.5">
                        <div className="font-mono-tech text-[10px] tracking-[0.12em] text-slate-400 uppercase">
                          {row.label}
                        </div>
                        <div dir="ltr" className="font-mono-tech mt-1 truncate text-xs font-medium text-white">
                          {row.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl border border-slate-400/16 bg-[#121C33] p-4">
                    <div className="font-mono-tech text-[10px] tracking-[0.12em] text-slate-400 uppercase">
                      {a.servers.specPbk}
                    </div>
                    <div dir="ltr" className="font-mono-tech mt-1 break-all text-xs text-[#06D6F2]">
                      {String(parsedRawParams.publicKey || 'N/A (TLS)')}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#10B981]/25 bg-[#10B981]/[0.06] p-4">
                    <div className="font-mono-tech mb-2.5 text-xs font-semibold text-[#6ee7b7]">
                      {a.servers.finalmaskTitle}
                    </div>
                    <div dir="ltr" className="grid grid-cols-3 gap-2 font-mono-tech text-xs">
                      <div className="rounded-lg border border-slate-400/16 bg-[#0B1120] p-2.5">
                        <span className="block text-[10px] text-slate-400">packets</span>
                        <span className="text-white">tlshello</span>
                      </div>
                      <div className="rounded-lg border border-slate-400/16 bg-[#0B1120] p-2.5">
                        <span className="block text-[10px] text-slate-400">length</span>
                        <span className="text-white">10-20</span>
                      </div>
                      <div className="rounded-lg border border-slate-400/16 bg-[#0B1120] p-2.5">
                        <span className="block text-[10px] text-slate-400">delay</span>
                        <span className="text-white">0</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-xs text-slate-300">
                      {a.servers.jsonCaption}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyJson}
                      className="btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
                    >
                      {copiedJson ? (
                        <Check className="h-3.5 w-3.5 text-[#10B981]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-slate-300" />
                      )}
                      <span>{copiedJson ? a.servers.copiedJson : a.servers.copyJson}</span>
                    </button>
                  </div>

                  <pre
                    dir="ltr"
                    className="font-mono-tech max-h-[68vh] overflow-auto rounded-xl border border-slate-400/16 bg-[#0B1120] p-4 text-[11px] leading-relaxed text-[#a5f3fc]"
                  >
                    {formattedXrayJson}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
