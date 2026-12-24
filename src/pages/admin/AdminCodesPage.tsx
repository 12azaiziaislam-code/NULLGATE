import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { adminApi, type AdminCode } from '../../lib/adminApi';

function formatDuration(sec: number): string {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const parts: string[] = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0) parts.push(`${h}h`);
  if (m > 0 || parts.length === 0) parts.push(`${m}m`);
  return parts.join(' ');
}

function formatTs(ts: number | null): string {
  if (!ts) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts * 1000));
}

export function AdminCodesPage() {
  const { refreshCounts } = useOutletContext<{ refreshCounts: () => void }>();

  const [codes, setCodes] = useState<AdminCode[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({
    available: 0,
    redeemed: 0,
    revoked: 0,
  });
  const [batches, setBatches] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [search, setSearch] = useState('');

  // Generator state
  const [planType, setPlanType] = useState<'1m' | '3m' | 'custom'>('1m');
  const [count, setCount] = useState(10);
  const [customDays, setCustomDays] = useState(7);
  const [customHours, setCustomHours] = useState(0);
  const [customMinutes, setCustomMinutes] = useState(0);
  const [batchLabel, setBatchLabel] = useState('');
  const [prefix, setPrefix] = useState('');
  const [generating, setGenerating] = useState(false);
  const [lastBatch, setLastBatch] = useState<string[]>([]);

  // Export scope
  const [exportStatus, setExportStatus] = useState<'available' | 'all'>('available');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const loadCodes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getCodes({
        status: statusFilter || undefined,
        plan_type: planFilter || undefined,
        batch_label: batchFilter || undefined,
        search: search.trim() || undefined,
      });
      setCodes(res.codes);
      setCounts(res.counts);
      setBatches(res.batches);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, planFilter, batchFilter, search]);

  useEffect(() => {
    loadCodes();
  }, [loadCodes]);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (generating) return;
    setGenerating(true);
    try {
      const res = await adminApi.generateCodes({
        plan_type: planType,
        count: Math.min(500, Math.max(1, count)),
        custom_days: planType === 'custom' ? customDays : undefined,
        custom_hours: planType === 'custom' ? customHours : undefined,
        custom_minutes: planType === 'custom' ? customMinutes : undefined,
        batch_label: batchLabel.trim() || undefined,
        prefix: prefix.trim() || undefined,
      });
      setLastBatch(res.codes.map((c) => c.code));
      showToast(`Generated ${res.count} encrypted codes in batch "${res.batch_label}"`);
      await loadCodes();
      refreshCounts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleCopyAllAvailable = async () => {
    const avail = codes.filter((c) => c.status === 'available').map((c) => c.code);
    if (avail.length === 0) {
      showToast('No available codes in current view.');
      return;
    }
    await copyText('all-avail', avail.join('\n'));
    showToast(`Copied ${avail.length} available codes to clipboard!`);
  };

  const handleDeleteCode = async (code: AdminCode) => {
    try {
      const res = await adminApi.deleteCode(code.id);
      showToast(
        res.action === 'deleted'
          ? `Deleted unused code ${code.code}`
          : `Revoked code ${code.code}`
      );
      await loadCodes();
      refreshCounts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove code');
    }
  };

  const csvUrl = adminApi.getExportCodesUrl({
    format: 'csv',
    status: exportStatus,
    batch_label: batchFilter || undefined,
  });
  const txtUrl = adminApi.getExportCodesUrl({
    format: 'txt',
    status: exportStatus,
    batch_label: batchFilter || undefined,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Smart Activation Codes
          </h1>
          <p className="text-xs text-slate-400">
            Generate ggsel batches, export CSV/TXT inventory, and audit permanent user bindings (Admin-only).
          </p>
        </div>

        <button
          type="button"
          onClick={loadCodes}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-[#0A0E15] px-3.5 py-2 text-xs font-medium text-slate-300 hover:border-[#00E5FF]/40 hover:text-white"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#00E5FF]" />
          <span>Refresh</span>
        </button>
      </div>

      {toast && (
        <div className="rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 px-4 py-2.5 text-xs font-medium text-[#6ee7b7]">
          {toast}
        </div>
      )}

      {/* Batch Generator Panel */}
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-[#00E5FF]/20 bg-[#090D14] p-5 sm:p-6"
      >
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#00E5FF]/30 bg-[#00E5FF]/10 text-[#00E5FF]">
            <KeyRound className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-white">
              Intelligent Batch Generator
            </h2>
            <p className="text-[11px] text-slate-400">
              Cryptographically secure short codes (0/O/1/I excluded) ready for instant ggsel upload.
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-12">
          {/* Plan Preset */}
          <div className="lg:col-span-4">
            <label className="font-mono-tech mb-1.5 block text-[10px] tracking-wider text-slate-500 uppercase">
              Plan Preset
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: '1m', label: '1M (170₽)' },
                  { id: '3m', label: '3M (450₽)' },
                  { id: 'custom', label: 'Custom' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPlanType(p.id)}
                  className={`cursor-pointer rounded-xl py-2.5 text-xs font-semibold transition ${
                    planType === p.id
                      ? 'border border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border border-white/8 bg-[#05070A] text-slate-400 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quantity Selector */}
          <div className="lg:col-span-4">
            <label className="font-mono-tech mb-1.5 block text-[10px] tracking-wider text-slate-500 uppercase">
              Quantity (1–500)
            </label>
            <div className="flex items-center gap-1.5">
              {[1, 10, 25, 50, 100].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setCount(q)}
                  className={`font-mono-tech cursor-pointer rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                    count === q
                      ? 'border border-[#00E5FF]/45 bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border border-white/8 bg-[#05070A] text-slate-400 hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={500}
                value={count}
                onChange={(e) => setCount(Math.min(500, Math.max(1, Number(e.target.value) || 1)))}
                className="font-mono-tech w-20 rounded-lg border border-white/10 bg-[#05070A] px-2.5 py-2 text-xs text-white focus:border-[#00E5FF]/50 focus:outline-none"
              />
            </div>
          </div>

          {/* Batch Label + Prefix */}
          <div className="grid grid-cols-2 gap-2.5 lg:col-span-4">
            <div>
              <label className="font-mono-tech mb-1.5 block text-[10px] tracking-wider text-slate-500 uppercase">
                Batch Label
              </label>
              <input
                type="text"
                value={batchLabel}
                onChange={(e) => setBatchLabel(e.target.value)}
                placeholder="ggsel-dec-1"
                className="font-mono-tech w-full rounded-xl border border-white/10 bg-[#05070A] px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-[#00E5FF]/50 focus:outline-none"
              />
            </div>
            <div>
              <label className="font-mono-tech mb-1.5 block text-[10px] tracking-wider text-slate-500 uppercase">
                Prefix (Opt)
              </label>
              <input
                type="text"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value.toUpperCase())}
                placeholder={planType === '1m' ? 'NG1M' : planType === '3m' ? 'NG3M' : 'NGC'}
                maxLength={6}
                className="font-mono-tech w-full rounded-xl border border-white/10 bg-[#05070A] px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-[#00E5FF]/50 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Custom Duration Inputs */}
        {planType === 'custom' && (
          <div className="mt-4 grid max-w-md grid-cols-3 gap-2.5 rounded-xl border border-white/8 bg-[#05070A]/80 p-3.5">
            {[
              { label: 'Days', val: customDays, set: setCustomDays },
              { label: 'Hours', val: customHours, set: setCustomHours },
              { label: 'Minutes', val: customMinutes, set: setCustomMinutes },
            ].map((f) => (
              <div key={f.label}>
                <label className="font-mono-tech mb-1 block text-[10px] text-slate-400">
                  {f.label}
                </label>
                <input
                  type="number"
                  min={0}
                  value={f.val}
                  onChange={(e) => f.set(Math.max(0, Number(e.target.value) || 0))}
                  className="font-mono-tech w-full rounded-lg border border-white/10 bg-[#090D14] px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            ))}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/8 pt-4">
          <div className="font-mono-tech flex flex-wrap gap-3 text-[11px]">
            <span className="text-[#10B981]">Available: {counts.available ?? 0}</span>
            <span className="text-[#00E5FF]">Bound/Redeemed: {counts.redeemed ?? 0}</span>
            <span className="text-rose-400">Revoked: {counts.revoked ?? 0}</span>
          </div>

          <button
            type="submit"
            disabled={generating}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#00E5FF] px-5 py-2.5 text-xs font-semibold text-[#05070A] shadow-[0_0_24px_-6px_rgba(0,229,255,0.65)] transition hover:bg-[#33ecff] disabled:opacity-50"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>Generate Encrypted Codes</span>
          </button>
        </div>

        {/* Instant Generated Preview */}
        {lastBatch.length > 0 && (
          <div className="mt-4 rounded-xl border border-[#10B981]/30 bg-[#05070A] p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-mono-tech text-[11px] font-semibold text-[#10B981]">
                LAST GENERATED BATCH ({lastBatch.length} CODES)
              </span>
              <button
                type="button"
                onClick={() => copyText('last-batch', lastBatch.join('\n'))}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#10B981]/35 bg-[#10B981]/10 px-2.5 py-1 text-[11px] font-semibold text-[#6ee7b7]"
              >
                {copiedKey === 'last-batch' ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedKey === 'last-batch' ? 'Copied!' : 'Copy Batch'}</span>
              </button>
            </div>
            <pre className="font-mono-tech max-h-32 overflow-y-auto text-xs text-slate-200">
              {lastBatch.join('\n')}
            </pre>
          </div>
        )}
      </form>

      {/* Export & Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-white/8 bg-[#090D14] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code or user_id..."
              className="font-mono-tech w-full rounded-lg border border-white/10 bg-[#05070A] py-2 pr-3 pl-9 text-xs text-white placeholder:text-slate-500 focus:border-[#00E5FF]/50 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-white/10 bg-[#05070A] px-3 py-2 text-xs text-slate-200 focus:border-[#00E5FF]/50 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="available">Available</option>
            <option value="redeemed">Reserved / Redeemed</option>
            <option value="revoked">Revoked</option>
          </select>

          <select
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            className="rounded-lg border border-white/10 bg-[#05070A] px-3 py-2 text-xs text-slate-200 focus:border-[#00E5FF]/50 focus:outline-none"
          >
            <option value="">All Plans</option>
            <option value="1m">1 Month</option>
            <option value="3m">3 Months</option>
            <option value="custom">Custom</option>
          </select>

          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="rounded-lg border border-white/10 bg-[#05070A] px-3 py-2 text-xs text-slate-200 focus:border-[#00E5FF]/50 focus:outline-none"
          >
            <option value="">All Batches</option>
            {batches.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        {/* Export Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={exportStatus}
            onChange={(e) => setExportStatus(e.target.value as 'available' | 'all')}
            className="rounded-lg border border-white/10 bg-[#05070A] px-2.5 py-2 text-xs text-slate-300"
          >
            <option value="available">Export: Available Only</option>
            <option value="all">Export: All</option>
          </select>

          <a
            href={txtUrl}
            download
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/35 bg-[#10B981]/12 px-3 py-2 text-xs font-semibold text-[#6ee7b7] hover:bg-[#10B981]/20"
          >
            <Download className="h-3.5 w-3.5" />
            <span>.TXT</span>
          </a>

          <a
            href={csvUrl}
            download
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-3 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20"
          >
            <Download className="h-3.5 w-3.5" />
            <span>.CSV</span>
          </a>

          <button
            type="button"
            onClick={handleCopyAllAvailable}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40"
          >
            {copiedKey === 'all-avail' ? (
              <Check className="h-3.5 w-3.5 text-[#10B981]" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#00E5FF]" />
            )}
            <span>Copy Available</span>
          </button>
        </div>
      </div>

      {/* Codes Registry Table (ADMIN-ONLY BINDING TRACKER) */}
      <div className="overflow-hidden rounded-2xl border border-white/8 bg-[#090D14]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead>
              <tr className="border-b border-white/8 bg-[#06090F] font-mono-tech text-[10px] tracking-wider text-slate-500 uppercase">
                <th className="px-4 py-3">Activation Code</th>
                <th className="px-4 py-3">Plan / Duration</th>
                <th className="px-4 py-3">Batch</th>
                <th className="px-4 py-3">Status & Account Binding (Admin Only)</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#00E5FF]" />
                  </td>
                </tr>
              ) : codes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    No activation codes found. Generate a batch above to begin.
                  </td>
                </tr>
              ) : (
                codes.map((c) => (
                  <tr key={c.id} className="transition hover:bg-white/[0.025]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tech font-bold tracking-wider text-white">
                          {c.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText(c.id, c.code)}
                          className="cursor-pointer text-slate-500 hover:text-[#00E5FF]"
                          title="Copy code"
                        >
                          {copiedKey === c.id ? (
                            <Check className="h-3.5 w-3.5 text-[#10B981]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono-tech rounded bg-white/[0.06] px-2 py-0.5 text-[11px] uppercase text-slate-200">
                        {c.plan_type}
                      </span>
                      <span className="font-mono-tech ml-2 text-[11px] text-slate-400">
                        {formatDuration(c.duration_seconds)}
                      </span>
                    </td>
                    <td className="font-mono-tech px-4 py-3 text-[11px] text-slate-400">
                      {c.batch_label || '—'}
                    </td>
                    <td className="px-4 py-3">
                      {c.status === 'available' && (
                        <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/35 bg-[#10B981]/12 px-2.5 py-0.5 text-[10px] font-bold text-[#10B981]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                          AVAILABLE
                        </span>
                      )}

                      {c.status === 'redeemed' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tech inline-flex items-center gap-1 rounded-full border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-2.5 py-0.5 text-[10px] font-bold text-[#00E5FF]">
                            RESERVED / BOUND
                          </span>
                          {c.redeemed_by_user_id && (
                            <div className="flex items-center gap-1.5">
                              <Link
                                to={`/admin/users?focus=${encodeURIComponent(c.redeemed_by_user_id)}`}
                                className="font-mono-tech text-[11px] font-semibold text-amber-300 underline decoration-amber-400/40 underline-offset-2 hover:text-amber-200"
                              >
                                Bound to: {c.redeemed_by_user_id}
                              </Link>
                              <Link
                                to={`/admin/users?focus=${encodeURIComponent(c.redeemed_by_user_id)}&chat=1`}
                                title="Open 1-on-1 chat with bound user"
                                className="rounded bg-white/[0.06] p-1 text-slate-300 hover:text-[#00E5FF]"
                              >
                                <MessageSquare className="h-3 w-3" />
                              </Link>
                            </div>
                          )}
                          {c.redeemed_at && (
                            <span className="font-mono-tech text-[10px] text-slate-500">
                              @ {formatTs(c.redeemed_at)}
                            </span>
                          )}
                        </div>
                      )}

                      {c.status === 'revoked' && (
                        <span className="font-mono-tech inline-flex items-center rounded-full border border-rose-500/35 bg-rose-500/12 px-2.5 py-0.5 text-[10px] font-bold text-rose-300">
                          REVOKED
                        </span>
                      )}
                    </td>
                    <td className="font-mono-tech px-4 py-3 text-[11px] text-slate-400">
                      {formatTs(c.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteCode(c)}
                        title={c.status === 'available' ? 'Delete unused code' : 'Revoke code'}
                        className="inline-flex cursor-pointer items-center rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-rose-400 transition hover:border-rose-500/50 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
