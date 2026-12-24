import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  ArrowRight,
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
  Server,
  Shield,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { SpotlightCard } from '../../components/SpotlightCard';
import { adminApi, type AdminServer } from '../../lib/adminApi';
import { useI18n } from '../../lib/i18n';
import { useAdminT } from '../../lib/locales/adminDict';

function pingColor(ms: number): string {
  if (ms <= 300) return 'text-[#10B981]';
  if (ms <= 800) return 'text-[#06D6F2]';
  return 'text-amber-400';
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

  const metrics = useMemo(() => {
    const countries = new Set(servers.map((s) => s.country_code)).size;
    const avgPing =
      servers.length > 0
        ? Math.round(servers.reduce((acc, s) => acc + s.ping_ms, 0) / servers.length)
        : null;
    return { countries, avgPing };
  }, [servers]);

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
          <p className="mt-1 text-xs text-zinc-400 sm:text-sm">{a.servers.subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!selectedServer}
            onClick={() => setDrawerOpen(true)}
            className="btn-primary inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{a.servers.showDetails}</span>
          </button>

          <button
            type="button"
            onClick={loadServers}
            title={a.common.refresh}
            className="btn-secondary inline-flex cursor-pointer items-center rounded-lg p-2"
          >
            <RefreshCw className="h-3.5 w-3.5 text-zinc-400" />
          </button>
        </div>
      </div>

      {/* Unified Architectural Telemetry KPI Bar */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.07] lg:grid-cols-4">
        {[
          { label: a.servers.kpiNodes, val: String(servers.length), icon: Server, accent: 'text-[#06D6F2]' },
          { label: a.servers.kpiCountries, val: String(metrics.countries), icon: Globe2, accent: 'text-white' },
          { label: a.servers.kpiAvgPing, val: metrics.avgPing ? `${metrics.avgPing} ms` : '—', icon: Gauge, accent: 'text-[#10B981]' },
          { label: a.servers.kpiProtection, val: 'REALITY + Frag', icon: ShieldCheck, accent: 'text-zinc-200' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <SpotlightCard key={card.label} className="p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[11px] font-medium text-zinc-400">{card.label}</span>
                <Icon className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              </div>
              <div dir="ltr" className={`font-mono-tech mt-3 truncate text-2xl font-semibold ${card.accent}`}>
                {card.val}
              </div>
            </SpotlightCard>
          );
        })}
      </div>

      {/* Verified Servers Table */}
      <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#080A0F]">
        {loading ? (
          <div className="py-16 text-center">
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-zinc-400" />
          </div>
        ) : servers.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.03] text-zinc-400">
              <Server className="h-5 w-5" />
            </div>
            <h3 className="font-display mt-4 text-base font-semibold text-white">
              {a.servers.emptyTitle}
            </h3>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
              {a.servers.emptyDesc}
            </p>
            <Link
              to="/admin/sources"
              className="btn-primary mt-5 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold"
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span>{a.servers.emptyCta}</span>
              <ArrowRight className={`h-3.5 w-3.5 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-start text-xs">
              <thead>
                <tr className="border-b border-white/[0.07] bg-[#0B0E14] font-mono-tech text-[10px] tracking-[0.12em] text-zinc-500 uppercase">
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
                {servers.map((srv) => {
                  const isSelected = srv.id === selectedId;
                  return (
                    <tr
                      key={srv.id}
                      onClick={() => {
                        setSelectedId(srv.id);
                        setDrawerOpen(true);
                      }}
                      className={`cursor-pointer transition ${
                        isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="text-lg">{srv.flag}</span>
                          <div>
                            <div className="font-display font-medium text-white">{srv.remark}</div>
                            <div dir="ltr" className="font-mono-tech text-[10px] text-zinc-500">
                              {srv.country_code} • {srv.address}:{srv.port}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          dir="ltr"
                          className="font-mono-tech rounded border border-white/[0.09] bg-white/[0.03] px-2 py-0.5 text-[10px] font-medium text-zinc-200"
                        >
                          {srv.protocol}
                        </span>
                      </td>
                      <td dir="ltr" className={`font-mono-tech px-4 py-3.5 font-semibold ${pingColor(srv.ping_ms)}`}>
                        {srv.ping_ms} ms
                      </td>
                      <td className="px-4 py-3.5">
                        {srv.ru_verified === 1 ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[#10B981]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> RU
                          </span>
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {srv.gemini_verified === 1 ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[#10B981]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> 200 OK
                          </span>
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-zinc-400">{srv.source_name || '—'}</td>
                      <td className="font-mono-tech px-4 py-3.5 text-[11px] text-zinc-400">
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
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 hover:border-white/20 hover:bg-white/[0.06]"
                          >
                            <Eye className="h-3.5 w-3.5 text-zinc-400" />
                            <span>{a.servers.inspect}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(srv.id)}
                            title={a.common.delete}
                            className="cursor-pointer rounded-lg border border-white/[0.09] bg-white/[0.03] p-1.5 text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10"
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
            className="flex h-full w-full max-w-2xl flex-col border-s border-white/[0.09] bg-[#080A0F] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.07] bg-[#0B0E14] px-6 py-4">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{selectedServer.flag}</span>
                <div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    {selectedServer.remark}
                  </h3>
                  <div dir="ltr" className="font-mono-tech text-[11px] text-[#06D6F2]">
                    {selectedServer.protocol} • {selectedServer.ping_ms}ms
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-zinc-500 hover:bg-white/[0.05] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 border-b border-white/[0.07] bg-[#050608] px-6 py-2.5">
              <button
                type="button"
                onClick={() => setDrawerTab('specs')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  drawerTab === 'specs'
                    ? 'bg-white/[0.1] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                <span>{a.servers.tabSpecs}</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('json')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  drawerTab === 'json'
                    ? 'bg-white/[0.1] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                <span>{a.servers.tabJson}</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {drawerTab === 'specs' ? (
                <div className="space-y-5">
                  <div className="grid gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.07] sm:grid-cols-2">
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
                      <div key={row.label} className="bg-[#050608] p-3.5">
                        <div className="font-mono-tech text-[10px] tracking-[0.12em] text-zinc-500 uppercase">
                          {row.label}
                        </div>
                        <div dir="ltr" className="font-mono-tech mt-1 truncate text-xs font-medium text-white">
                          {row.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl border border-white/[0.08] bg-[#050608] p-4">
                    <div className="font-mono-tech text-[10px] tracking-[0.12em] text-zinc-500 uppercase">
                      {a.servers.specPbk}
                    </div>
                    <div dir="ltr" className="font-mono-tech mt-1 break-all text-xs text-[#06D6F2]">
                      {String(parsedRawParams.publicKey || 'N/A (TLS)')}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#10B981]/25 bg-[#10B981]/[0.05] p-4">
                    <div className="font-mono-tech mb-2.5 text-xs font-semibold text-[#10B981]">
                      {a.servers.finalmaskTitle}
                    </div>
                    <div dir="ltr" className="grid grid-cols-3 gap-2 font-mono-tech text-xs">
                      <div className="rounded-lg border border-white/[0.07] bg-[#050608] p-2.5">
                        <span className="block text-[10px] text-zinc-500">packets</span>
                        <span className="text-white">tlshello</span>
                      </div>
                      <div className="rounded-lg border border-white/[0.07] bg-[#050608] p-2.5">
                        <span className="block text-[10px] text-zinc-500">length</span>
                        <span className="text-white">10-20</span>
                      </div>
                      <div className="rounded-lg border border-white/[0.07] bg-[#050608] p-2.5">
                        <span className="block text-[10px] text-zinc-500">delay</span>
                        <span className="text-white">0</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-xs text-zinc-400">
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
                        <Copy className="h-3.5 w-3.5 text-zinc-400" />
                      )}
                      <span>{copiedJson ? a.servers.copiedJson : a.servers.copyJson}</span>
                    </button>
                  </div>

                  <pre
                    dir="ltr"
                    className="font-mono-tech max-h-[68vh] overflow-auto rounded-xl border border-white/[0.08] bg-[#050608] p-4 text-[11px] leading-relaxed text-zinc-200"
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
