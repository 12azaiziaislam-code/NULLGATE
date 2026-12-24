import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  Link2,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  ShieldOff,
  Trash2,
} from 'lucide-react';
import { SpotlightCard } from '../../components/SpotlightCard';
import { adminApi, type AdminCode } from '../../lib/adminApi';
import { useI18n } from '../../lib/i18n';
import { useAdminT } from '../../lib/locales/adminDict';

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

export function AdminCodesPage() {
  const { refreshCounts } = useOutletContext<{ refreshCounts: () => void }>();
  const { localeTag } = useI18n();
  const a = useAdminT();

  const [codes, setCodes] = useState<AdminCode[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({
    available: 0,
    redeemed: 0,
    revoked: 0,
  });
  const [batches, setBatches] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [search, setSearch] = useState('');

  const [planType, setPlanType] = useState<'1m' | '3m' | 'custom'>('1m');
  const [count, setCount] = useState(10);
  const [customDays, setCustomDays] = useState(7);
  const [customHours, setCustomHours] = useState(0);
  const [customMinutes, setCustomMinutes] = useState(0);
  const [batchLabel, setBatchLabel] = useState('');
  const [prefix, setPrefix] = useState('');
  const [generating, setGenerating] = useState(false);
  const [lastBatch, setLastBatch] = useState<string[]>([]);

  const [exportStatus, setExportStatus] = useState<'available' | 'all'>('available');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const formatTs = useCallback(
    (ts: number | null): string => {
      if (!ts) return '-';
      return new Intl.DateTimeFormat(localeTag, {
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ts * 1000));
    },
    [localeTag]
  );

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
      showToast(`+${res.count} (${res.batch_label}) ✓`);
      await loadCodes();
      refreshCounts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error');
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
    if (avail.length === 0) return;
    await copyText('all-avail', avail.join('\n'));
    showToast(`${avail.length} ${a.common.copied}`);
  };

  const handleDeleteCode = async (code: AdminCode) => {
    try {
      await adminApi.deleteCode(code.id);
      showToast(`${code.code} ✓`);
      await loadCodes();
      refreshCounts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error');
    }
  };

  const previewPrefix =
    prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) ||
    (planType === '1m' ? 'NG1M' : planType === '3m' ? 'NG3M' : 'NGC');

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
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {a.codes.title}
          </h1>
          <p className="mt-1 text-xs text-slate-300 sm:text-sm">{a.codes.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={loadCodes}
          className="btn-secondary inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium"
        >
          <RefreshCw className="h-3.5 w-3.5 text-slate-300" />
          <span>{a.common.refresh}</span>
        </button>
      </div>

      {toast && (
        <div className="rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-4 py-2.5 text-xs font-medium text-[#6ee7b7]">
          {toast}
        </div>
      )}

      {/* Unified Architectural Inventory KPI Frame */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.07] sm:grid-cols-3">
        {[
          { label: a.codes.kpiAvailable, val: counts.available ?? 0, icon: CheckCircle2, dot: 'bg-emerald-400' },
          { label: a.codes.kpiBound, val: counts.redeemed ?? 0, icon: Link2, dot: 'bg-[#2DD4BF]' },
          { label: a.codes.kpiRevoked, val: counts.revoked ?? 0, icon: ShieldOff, dot: 'bg-rose-400' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <SpotlightCard key={card.label} className="p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A6B3]">
                  <span className={`h-1.5 w-1.5 rounded-full ${card.dot}`} />
                  <span>{card.label}</span>
                </span>
                <Icon className="h-4 w-4 text-[#6E7382]" />
              </div>
              <div dir="ltr" className="font-mono-tech mt-3 text-3xl font-semibold text-[#F3F4F6]">
                {card.val}
              </div>
            </SpotlightCard>
          );
        })}
      </div>

      {/* Batch Generator Studio Frame */}
      <form
        onSubmit={handleGenerate}
        className="relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[#181A20] p-6 sm:p-7"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
        />

        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              {a.codes.genTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">{a.codes.genSubtitle}</p>
          </div>

          <div className="rounded-lg border border-white/[0.08] bg-[#111216] px-3.5 py-2">
            <div className="font-mono-tech text-[9px] tracking-[0.14em] text-slate-400 uppercase">
              {a.codes.previewFormat}
            </div>
            <div dir="ltr" className="font-mono-tech mt-0.5 text-xs font-semibold tracking-[0.14em] text-[#2DD4BF]">
              {previewPrefix}-7K9X-4P2Q
            </div>
          </div>
        </div>

        {/* Row 1: Plan & Quantity */}
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <label className="font-mono-tech mb-2 block text-[10px] font-medium tracking-[0.12em] text-slate-400 uppercase">
              {a.codes.planPreset}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: '1m', label: a.codes.plan1m },
                  { id: '3m', label: a.codes.plan3m },
                  { id: 'custom', label: a.codes.planCustom },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPlanType(p.id)}
                  className={`cursor-pointer rounded-lg px-2.5 py-2.5 text-xs font-medium transition ${
                    planType === p.id
                      ? 'border border-white/25 bg-white/[0.1] text-white'
                      : 'border border-white/[0.08] bg-[#111216] text-slate-300 hover:border-white/15 hover:text-zinc-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7">
            <label className="font-mono-tech mb-2 block text-[10px] font-medium tracking-[0.12em] text-slate-400 uppercase">
              {a.codes.quantity}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {[1, 10, 25, 50, 100].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setCount(q)}
                  className={`font-mono-tech cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    count === q
                      ? 'border border-white/25 bg-white/[0.1] text-white'
                      : 'border border-white/[0.08] bg-[#111216] text-slate-300 hover:text-zinc-200'
                  }`}
                >
                  {q}
                </button>
              ))}
              <input
                type="number"
                dir="ltr"
                min={1}
                max={500}
                value={count}
                onChange={(e) => setCount(Math.min(500, Math.max(1, Number(e.target.value) || 1)))}
                className="font-mono-tech w-24 rounded-lg border border-white/[0.1] bg-[#111216] px-3 py-2 text-xs font-semibold text-white focus:border-white/25 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Custom Duration */}
        {planType === 'custom' && (
          <div className="mt-4 grid max-w-md grid-cols-3 gap-3 rounded-xl border border-white/[0.08] bg-[#111216] p-4">
            {[
              { label: a.common.days, val: customDays, set: setCustomDays },
              { label: a.common.hours, val: customHours, set: setCustomHours },
              { label: a.common.minutes, val: customMinutes, set: setCustomMinutes },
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
                  className="font-mono-tech w-full rounded-lg border border-white/[0.09] bg-[#1D2028] px-3 py-2 text-xs text-white focus:border-white/25 focus:outline-none"
                />
              </div>
            ))}
          </div>
        )}

        {/* Row 2: Batch Label + Prefix + Generate CTA */}
        <div className="mt-5 grid items-end gap-4 border-t border-white/[0.08] pt-5 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label className="font-mono-tech mb-1.5 block text-[10px] font-medium tracking-[0.12em] text-slate-400 uppercase">
              {a.codes.batchLabel}
            </label>
            <input
              type="text"
              dir="ltr"
              value={batchLabel}
              onChange={(e) => setBatchLabel(e.target.value)}
              placeholder="ggsel-dec-batch-1"
              className="font-mono-tech w-full rounded-lg border border-white/[0.09] bg-[#111216] px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:border-white/25 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="font-mono-tech mb-1.5 block text-[10px] font-medium tracking-[0.12em] text-slate-400 uppercase">
              {a.codes.prefixOpt}
            </label>
            <input
              type="text"
              dir="ltr"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value.toUpperCase())}
              placeholder={previewPrefix}
              maxLength={6}
              className="font-mono-tech w-full rounded-lg border border-white/[0.09] bg-[#111216] px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:border-white/25 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-4">
            <button
              type="submit"
              disabled={generating}
              className="btn-primary flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-xs font-semibold disabled:opacity-45"
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>{a.codes.generateBtn}</span>
            </button>
          </div>
        </div>

        {/* Last Generated Batch Output */}
        {lastBatch.length > 0 && (
          <div className="mt-5 rounded-xl border border-[#10B981]/25 bg-[#111216] p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="font-mono-tech text-[11px] font-semibold text-[#10B981]">
                {a.codes.lastBatchTitle} ({lastBatch.length})
              </span>
              <button
                type="button"
                onClick={() => copyText('last-batch', lastBatch.join('\n'))}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-3 py-1 text-[11px] font-medium text-[#6ee7b7]"
              >
                {copiedKey === 'last-batch' ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedKey === 'last-batch' ? a.common.copied : a.codes.copyBatch}</span>
              </button>
            </div>
            <pre dir="ltr" className="font-mono-tech max-h-32 overflow-y-auto text-xs text-zinc-200">
              {lastBatch.join('\n')}
            </pre>
          </div>
        )}
      </form>

      {/* Filter & Export Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#181A20] p-3.5 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={a.codes.searchPlaceholder}
              className="font-mono-tech w-full rounded-lg border border-white/[0.08] bg-[#111216] py-2 ps-9 pe-3 text-xs text-white placeholder:text-zinc-600 focus:border-white/25 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-white/[0.08] bg-[#111216] px-3 py-2 text-xs text-zinc-200 focus:border-white/25 focus:outline-none"
          >
            <option value="">{a.codes.allStatuses}</option>
            <option value="available">{a.common.available}</option>
            <option value="redeemed">{a.common.redeemed}</option>
            <option value="revoked">{a.common.revoked}</option>
          </select>

          <select
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            className="rounded-lg border border-white/[0.08] bg-[#111216] px-3 py-2 text-xs text-zinc-200 focus:border-white/25 focus:outline-none"
          >
            <option value="">{a.codes.allPlans}</option>
            <option value="1m">1M</option>
            <option value="3m">3M</option>
            <option value="custom">Custom</option>
          </select>

          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="rounded-lg border border-white/[0.08] bg-[#111216] px-3 py-2 text-xs text-zinc-200 focus:border-white/25 focus:outline-none"
          >
            <option value="">{a.codes.allBatches}</option>
            {batches.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={exportStatus}
            onChange={(e) => setExportStatus(e.target.value as 'available' | 'all')}
            className="rounded-lg border border-white/[0.08] bg-[#111216] px-3 py-2 text-xs text-slate-200"
          >
            <option value="available">{a.codes.exportAvailable}</option>
            <option value="all">{a.codes.exportAll}</option>
          </select>

          <a
            href={txtUrl}
            download
            className="btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
          >
            <Download className="h-3.5 w-3.5 text-[#8E94A4]" />
            <span>.TXT</span>
          </a>

          <a
            href={csvUrl}
            download
            className="btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
          >
            <Download className="h-3.5 w-3.5 text-[#8E94A4]" />
            <span>.CSV</span>
          </a>

          <button
            type="button"
            onClick={handleCopyAllAvailable}
            className="btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
          >
            {copiedKey === 'all-avail' ? (
              <Check className="h-3.5 w-3.5 text-[#10B981]" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-slate-300" />
            )}
            <span>{a.codes.copyAvailable}</span>
          </button>
        </div>
      </div>

      {/* Codes Registry Table */}
      <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#181A20]">
        {loading ? (
          <div className="py-16 text-center">
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-slate-300" />
          </div>
        ) : codes.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.03] text-slate-300">
              <KeyRound className="h-5 w-5" />
            </div>
            <h3 className="font-display mt-4 text-base font-semibold text-white">
              {a.codes.emptyTitle}
            </h3>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-300">
              {a.codes.emptyDesc}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-start text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] bg-[#1D2028] font-mono-tech text-[10px] tracking-[0.12em] text-slate-400 uppercase">
                  <th className="px-4 py-3 text-start">{a.codes.colCode}</th>
                  <th className="px-4 py-3 text-start">{a.codes.colPlanDur}</th>
                  <th className="px-4 py-3 text-start">{a.codes.colBatch}</th>
                  <th className="px-4 py-3 text-start">{a.codes.colBinding}</th>
                  <th className="px-4 py-3 text-start">{a.codes.colCreated}</th>
                  <th className="px-4 py-3 text-end">{a.codes.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {codes.map((c) => (
                  <tr key={c.id} className="transition hover:bg-white/[0.025]">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span dir="ltr" className="font-mono-tech font-semibold tracking-wider text-white">
                          {c.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText(c.id, c.code)}
                          className="cursor-pointer rounded p-1 text-slate-400 hover:bg-white/[0.05] hover:text-white"
                          title={a.common.copy}
                        >
                          {copiedKey === c.id ? (
                            <Check className="h-3.5 w-3.5 text-[#10B981]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-mono-tech rounded border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[11px] font-medium uppercase text-zinc-200">
                        {c.plan_type}
                      </span>
                      <span dir="ltr" className="font-mono-tech ms-2 text-[11px] text-slate-400">
                        {formatDuration(c.duration_seconds)}
                      </span>
                    </td>
                    <td dir="ltr" className="font-mono-tech px-4 py-3.5 text-[11px] text-slate-300">
                      {c.batch_label || '-'}
                    </td>
                    <td className="px-4 py-3.5">
                      {c.status === 'available' && (
                        <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-md border border-[#10B981]/25 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-semibold text-[#10B981]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                          {a.codes.badgeAvailable}
                        </span>
                      )}

                      {c.status === 'redeemed' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tech inline-flex items-center gap-1 rounded-md border border-[#2DD4BF]/25 bg-[#2DD4BF]/10 px-2 py-0.5 text-[10px] font-semibold text-[#2DD4BF]">
                            {a.codes.badgeBound}
                          </span>
                          {c.redeemed_by_user_id && (
                            <div className="flex items-center gap-1.5">
                              <Link
                                to={`/admin/users?focus=${encodeURIComponent(c.redeemed_by_user_id)}`}
                                className="font-mono-tech text-[11px] font-medium text-amber-300 underline decoration-amber-400/35 underline-offset-2 hover:text-amber-200"
                              >
                                {a.codes.boundTo}: {c.redeemed_by_user_id}
                              </Link>
                              <Link
                                to={`/admin/users?focus=${encodeURIComponent(c.redeemed_by_user_id)}&chat=1`}
                                className="rounded bg-white/[0.05] p-1 text-slate-300 hover:text-white"
                              >
                                <MessageSquare className="h-3 w-3" />
                              </Link>
                            </div>
                          )}
                          {c.redeemed_at && (
                            <span className="font-mono-tech text-[10px] text-slate-400">
                              {formatTs(c.redeemed_at)}
                            </span>
                          )}
                        </div>
                      )}

                      {c.status === 'revoked' && (
                        <span className="font-mono-tech inline-flex items-center rounded-md border border-rose-500/25 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                          {a.codes.badgeRevoked}
                        </span>
                      )}
                    </td>
                    <td className="font-mono-tech px-4 py-3.5 text-[11px] text-slate-300">
                      {formatTs(c.created_at)}
                    </td>
                    <td className="px-4 py-3.5 text-end">
                      <button
                        type="button"
                        onClick={() => handleDeleteCode(c)}
                        title={a.common.delete}
                        className="inline-flex cursor-pointer items-center rounded-lg border border-white/[0.08] bg-white/[0.03] p-1.5 text-[#7E8494] transition hover:border-rose-500/35 hover:bg-rose-500/10 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
