import { useCallback, useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  Loader2,
  RefreshCw,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { adminApi, type AdminServer } from '../../lib/adminApi';

function pingColor(ms: number): string {
  if (ms <= 300) return 'text-[#10B981]';
  if (ms <= 800) return 'text-[#00E5FF]';
  return 'text-amber-400';
}

function formatTs(ts: number): string {
  return new Intl.DateTimeFormat('en-GB', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts * 1000));
}

export function AdminServersPage() {
  const { refreshCounts } = useOutletContext<{ refreshCounts: () => void }>();

  const [servers, setServers] = useState<AdminServer[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'specs' | 'json'>('specs');
  const [copiedJson, setCopiedJson] = useState(false);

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Verified Servers Inspector
          </h1>
          <p className="text-xs text-slate-400">
            Production D1 nodes that passed Xray-core tunnel, Google Gemini 200 OK, and Russia TCP reachability gates.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!selectedServer}
            onClick={() => setDrawerOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#05070A] transition hover:bg-[#33ecff] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Show Details / إظهار التفاصيل</span>
          </button>

          <button
            type="button"
            onClick={loadServers}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-[#0A0E15] px-3 py-2 text-xs text-slate-300 hover:border-[#00E5FF]/40"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#00E5FF]" />
          </button>
        </div>
      </div>

      {/* Servers Table */}
      <div className="overflow-hidden rounded-2xl border border-white/8 bg-[#090D14]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead>
              <tr className="border-b border-white/8 bg-[#06090F] font-mono-tech text-[10px] tracking-wider text-slate-500 uppercase">
                <th className="px-4 py-3">Country / Remark</th>
                <th className="px-4 py-3">Protection Protocol</th>
                <th className="px-4 py-3">Ping</th>
                <th className="px-4 py-3">RU Check</th>
                <th className="px-4 py-3">Gemini OK</th>
                <th className="px-4 py-3">Source Origin</th>
                <th className="px-4 py-3">Last Checked</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#00E5FF]" />
                  </td>
                </tr>
              ) : servers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                    No verified servers synced yet. Trigger a scan from the sidebar or GitHub Sources page.
                  </td>
                </tr>
              ) : (
                servers.map((srv) => {
                  const isSelected = srv.id === selectedId;
                  return (
                    <tr
                      key={srv.id}
                      onClick={() => {
                        setSelectedId(srv.id);
                        setDrawerOpen(true);
                      }}
                      className={`cursor-pointer transition ${
                        isSelected
                          ? 'bg-[#00E5FF]/10'
                          : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="text-lg">{srv.flag}</span>
                          <div>
                            <div className="font-display font-semibold text-white">
                              {srv.remark}
                            </div>
                            <div className="font-mono-tech text-[10px] text-slate-500">
                              {srv.country_code} • {srv.address}:{srv.port}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-mono-tech rounded-md border border-[#00E5FF]/25 bg-[#00E5FF]/10 px-2.5 py-1 text-[10px] font-semibold text-[#00E5FF]">
                          {srv.protocol}
                        </span>
                      </td>
                      <td className={`font-mono-tech px-4 py-3.5 font-bold ${pingColor(srv.ping_ms)}`}>
                        {srv.ping_ms} ms
                      </td>
                      <td className="px-4 py-3.5">
                        {srv.ru_verified === 1 ? (
                          <span className="inline-flex items-center gap-1 text-[#10B981]">
                            <CheckCircle2 className="h-4 w-4" /> RU
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {srv.gemini_verified === 1 ? (
                          <span className="inline-flex items-center gap-1 text-[#10B981]">
                            <CheckCircle2 className="h-4 w-4" /> 200 OK
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-300">
                        {srv.source_name || '—'}
                      </td>
                      <td className="font-mono-tech px-4 py-3.5 text-[11px] text-slate-400">
                        {formatTs(srv.checked_at)}
                      </td>
                      <td
                        className="px-4 py-3.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedId(srv.id);
                              setDrawerOpen(true);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Inspect</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(srv.id)}
                            title="Remove server"
                            className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-rose-400 hover:border-rose-500/50 hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inspect Details Slide-over Drawer */}
      {drawerOpen && selectedServer && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-2xl flex-col border-l border-white/10 bg-[#070B12] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/8 px-6 py-4">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{selectedServer.flag}</span>
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    {selectedServer.remark}
                  </h3>
                  <div className="font-mono-tech text-[11px] text-[#00E5FF]">
                    {selectedServer.protocol} • {selectedServer.ping_ms}ms
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-2 border-b border-white/8 bg-[#05080E] px-6 py-3">
              <button
                type="button"
                onClick={() => setDrawerTab('specs')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  drawerTab === 'specs'
                    ? 'border border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#00E5FF]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                <span>Injection & Security Specs</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('json')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  drawerTab === 'json'
                    ? 'border border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#00E5FF]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                <span>Complete Injected Xray JSON</span>
              </button>
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-6">
              {drawerTab === 'specs' ? (
                <div className="space-y-5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      { label: 'Server Address', value: selectedServer.address },
                      { label: 'Port', value: String(selectedServer.port) },
                      { label: 'SNI / ServerName', value: String(parsedRawParams.sni || '—') },
                      { label: 'uTLS Fingerprint', value: String(parsedRawParams.fingerprint || 'firefox') },
                      { label: 'Flow', value: String(parsedRawParams.flow || 'none') },
                      { label: 'Short ID (sid)', value: String(parsedRawParams.shortId || '—') },
                      { label: 'Exit GeoIP', value: String(parsedRawParams.exitIp || selectedServer.country_name) },
                      { label: 'Source Origin', value: selectedServer.source_name || '—' },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="rounded-xl border border-white/8 bg-[#05070A] p-3.5"
                      >
                        <div className="font-mono-tech text-[10px] tracking-wider text-slate-500 uppercase">
                          {row.label}
                        </div>
                        <div className="font-mono-tech mt-1 truncate text-xs font-semibold text-white">
                          {row.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Public Key */}
                  <div className="rounded-xl border border-white/8 bg-[#05070A] p-3.5">
                    <div className="font-mono-tech text-[10px] tracking-wider text-slate-500 uppercase">
                      REALITY Public Key (pbk)
                    </div>
                    <div className="font-mono-tech mt-1 break-all text-xs text-[#00E5FF]">
                      {String(parsedRawParams.publicKey || 'N/A (TLS)')}
                    </div>
                  </div>

                  {/* Finalmask Anti-DPI Fragmentation Spec */}
                  <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/[0.05] p-4">
                    <div className="font-mono-tech mb-2 text-xs font-bold text-[#10B981]">
                      FINALMASK ANTI-DPI FRAGMENTATION INJECTED
                    </div>
                    <div className="grid grid-cols-3 gap-2 font-mono-tech text-xs">
                      <div className="rounded-lg bg-[#05070A] p-2.5">
                        <span className="block text-[10px] text-slate-500">packets</span>
                        <span className="text-white">tlshello</span>
                      </div>
                      <div className="rounded-lg bg-[#05070A] p-2.5">
                        <span className="block text-[10px] text-slate-500">length</span>
                        <span className="text-white">10-20</span>
                      </div>
                      <div className="rounded-lg bg-[#05070A] p-2.5">
                        <span className="block text-[10px] text-slate-500">delay</span>
                        <span className="text-white">0</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-xs text-slate-400">
                      Exact Happ-delivered Xray JSON object
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyJson}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-3 py-1.5 text-xs font-semibold text-[#00E5FF]"
                    >
                      {copiedJson ? (
                        <Check className="h-3.5 w-3.5 text-[#10B981]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedJson ? 'Copied JSON!' : 'Copy JSON'}</span>
                    </button>
                  </div>

                  <pre className="font-mono-tech max-h-[68vh] overflow-auto rounded-xl border border-white/10 bg-[#040609] p-4 text-[11px] leading-relaxed text-[#a5f3fc]">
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
