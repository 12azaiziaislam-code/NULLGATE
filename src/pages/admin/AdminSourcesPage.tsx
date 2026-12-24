import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitBranch,
  Globe2,
  Layers,
  Loader2,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Shield,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  adminApi,
  type AdminSourceEntry,
  type WorkflowRunInfo,
} from '../../lib/adminApi';
import { useI18n } from '../../lib/i18n';
import { useAdminT } from '../../lib/locales/adminDict';

export function AdminSourcesPage() {
  const { localeTag } = useI18n();
  const a = useAdminT();

  const [repo, setRepo] = useState('12azaiziaislam-code/NULLGATE');
  const [sources, setSources] = useState<AdminSourceEntry[]>([]);
  const [runs, setRuns] = useState<WorkflowRunInfo[]>([]);
  const [workflowAvailable, setWorkflowAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [triggering, setTriggering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [commitInfo, setCommitInfo] = useState<{ sha: string; url: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newTier, setNewTier] = useState<'russia_priority' | 'global_pool'>('russia_priority');
  const [newNotes, setNewNotes] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminSourceEntry | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 5000);
  };

  const loadSources = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getSources();
      setRepo(res.repo);
      const sorted = [...res.sources].sort((aItem, bItem) => aItem.priority - bItem.priority);
      setSources(sorted);
      setRuns(res.workflow_runs);
      setWorkflowAvailable(res.workflow_available);
      setDirty(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load GitHub sources');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSources();
  }, [loadSources]);

  const renumber = (arr: AdminSourceEntry[]): AdminSourceEntry[] =>
    arr.map((item, idx) => ({ ...item, priority: idx + 1 }));

  const toggleEnabled = (id: string) => {
    setSources((prev) =>
      prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s))
    );
    setDirty(true);
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= sources.length) return;
    setSources((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, moved);
      return renumber(copy);
    });
    setDirty(true);
  };

  const handleAddSource = (e: FormEvent) => {
    e.preventDefault();
    const url = newUrl.trim();
    const name = newName.trim();
    if (!url || !name) return;
    const slug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `src-${Date.now()}`;
    const entry: AdminSourceEntry = {
      id: `${slug}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      url,
      tier: newTier,
      enabled: true,
      priority: sources.length + 1,
      notes: newNotes.trim(),
    };
    setSources((prev) => renumber([...prev, entry]));
    setDirty(true);
    setAddOpen(false);
    setNewName('');
    setNewUrl('');
    setNewNotes('');
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    setSources((prev) => renumber(prev.filter((s) => s.id !== deleteTarget.id)));
    setDirty(true);
    setDeleteTarget(null);
  };

  const handleSaveToGithub = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await adminApi.saveSources(sources);
      setSources(res.sources);
      setDirty(false);
      setCommitInfo({ sha: res.commit_sha, url: res.commit_url });
      showToast(`GitHub ✓ (${res.commit_sha.slice(0, 7)})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save to GitHub');
    } finally {
      setSaving(false);
    }
  };

  const handleTriggerScan = async () => {
    if (triggering) return;
    setTriggering(true);
    setError(null);
    try {
      const res = await adminApi.triggerScan();
      showToast(res.message);
      window.setTimeout(loadSources, 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to trigger scan');
    } finally {
      setTriggering(false);
    }
  };

  const enabledCount = sources.filter((s) => s.enabled).length;
  const ruPriorityCount = sources.filter((s) => s.tier === 'russia_priority').length;
  const globalCount = sources.filter((s) => s.tier === 'global_pool').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-metallic text-2xl font-bold sm:text-3xl">
              {a.sources.title}
            </h1>
            <span
              dir="ltr"
              className="font-mono-tech rounded-lg border border-[#00E5FF]/25 bg-[#00E5FF]/10 px-2.5 py-1 text-[11px] font-semibold text-[#00E5FF]"
            >
              {repo}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400 sm:text-sm">{a.sources.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="glass-card glass-card-hover inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5 text-[#00E5FF]" />
            <span>{a.sources.addSource}</span>
          </button>

          <button
            type="button"
            disabled={!dirty || saving}
            onClick={handleSaveToGithub}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
              dirty
                ? 'bg-gradient-to-r from-[#10B981] to-[#22C55E] text-[#05070A] shadow-[0_8px_24px_-6px_rgba(16,185,129,0.65)]'
                : 'border border-white/10 bg-white/[0.03] text-slate-500'
            } disabled:cursor-not-allowed`}
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>{dirty ? a.sources.saveSync : a.sources.synced}</span>
          </button>

          <button
            type="button"
            onClick={loadSources}
            className="glass-card inline-flex cursor-pointer items-center rounded-xl p-2 text-slate-300 hover:border-[#00E5FF]/40"
            title={a.common.refresh}
          >
            <RefreshCw className="h-4 w-4 text-[#00E5FF]" />
          </button>
        </div>
      </div>

      {/* Top 4 Telemetry Cards */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {[
          {
            label: a.sources.kpiTotal,
            val: sources.length,
            icon: Layers,
            accent: 'text-white',
            iconBg: 'border-white/12 bg-white/[0.05] text-slate-200',
            topBar: 'from-white/30 to-transparent',
          },
          {
            label: a.sources.kpiEnabled,
            val: enabledCount,
            icon: Radio,
            accent: 'text-[#10B981]',
            iconBg: 'border-[#10B981]/30 bg-[#10B981]/12 text-[#10B981]',
            topBar: 'from-[#10B981]/65 to-transparent',
          },
          {
            label: a.sources.kpiRuPriority,
            val: ruPriorityCount,
            icon: Shield,
            accent: 'text-[#00E5FF]',
            iconBg: 'border-[#00E5FF]/30 bg-[#00E5FF]/12 text-[#00E5FF]',
            topBar: 'from-[#00E5FF]/70 to-transparent',
          },
          {
            label: a.sources.kpiGlobal,
            val: globalCount,
            icon: Globe2,
            accent: 'text-slate-200',
            iconBg: 'border-white/12 bg-white/[0.05] text-slate-300',
            topBar: 'from-slate-400/50 to-transparent',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="glass-card relative overflow-hidden rounded-2xl p-4 sm:p-5">
              <div
                aria-hidden="true"
                className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${card.topBar}`}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[11px] font-medium text-slate-400">{card.label}</span>
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${card.iconBg}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div dir="ltr" className={`font-mono-tech mt-3 text-3xl font-bold ${card.accent}`}>
                {card.val}
              </div>
            </div>
          );
        })}
      </div>

      {toast && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 px-4 py-2.5 text-xs text-[#6ee7b7]">
          <span>{toast}</span>
          {commitInfo?.url && (
            <a
              href={commitInfo.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono-tech inline-flex items-center gap-1 underline"
            >
              {commitInfo.sha.slice(0, 7)} <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Balanced 12-Col Split Mission Layout: 8 cols Sources + 4 cols Sticky GH Actions */}
      <div className="grid items-start gap-6 xl:grid-cols-12">
        {/* Sources List */}
        <div className="glass-card overflow-hidden rounded-2xl xl:col-span-8">
          <div className="flex items-center justify-between border-b border-white/8 bg-[#060910] px-5 py-3.5">
            <span dir="ltr" className="font-mono-tech text-[11px] font-semibold text-slate-300">
              data/sources.json ({enabledCount}/{sources.length})
            </span>
            {dirty && (
              <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/12 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                {a.sources.unsaved}
              </span>
            )}
          </div>

          {loading ? (
            <div className="py-16 text-center">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#00E5FF]" />
            </div>
          ) : (
            <div className="divide-y divide-white/6">
              {sources.map((src, idx) => (
                <div
                  key={src.id}
                  className={`flex flex-col gap-3 px-5 py-4 transition hover:bg-white/[0.025] sm:flex-row sm:items-center sm:justify-between ${
                    src.enabled ? '' : 'opacity-55'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      dir="ltr"
                      className="font-mono-tech mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#05070A] text-xs font-bold text-[#00E5FF]"
                    >
                      {String(src.priority).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold text-white">
                          {src.name}
                        </span>
                        <span
                          className={`font-mono-tech rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            src.tier === 'russia_priority'
                              ? 'border border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00E5FF]'
                              : 'border border-white/12 bg-white/[0.05] text-slate-300'
                          }`}
                        >
                          {src.tier === 'russia_priority'
                            ? a.sources.tierRu
                            : a.sources.tierGlobal}
                        </span>
                      </div>
                      <div dir="ltr" className="font-mono-tech mt-1 truncate text-[11px] text-slate-400">
                        {src.url}
                      </div>
                      {src.notes && (
                        <div className="mt-1 text-[11px] text-slate-500">{src.notes}</div>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveItem(idx, -1)}
                      className="cursor-pointer rounded-lg border border-white/10 bg-[#05070A] p-1.5 text-slate-300 hover:border-[#00E5FF]/45 disabled:opacity-25"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sources.length - 1}
                      onClick={() => moveItem(idx, 1)}
                      className="cursor-pointer rounded-lg border border-white/10 bg-[#05070A] p-1.5 text-slate-300 hover:border-[#00E5FF]/45 disabled:opacity-25"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>

                    {/* Tactile Pill Toggle Switch */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={src.enabled}
                      onClick={() => toggleEnabled(src.id)}
                      title={src.enabled ? a.sources.enabled : a.sources.disabled}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
                        src.enabled
                          ? 'border-[#10B981]/50 bg-[#10B981]/25'
                          : 'border-white/12 bg-[#05070A]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full transition-transform ${
                          src.enabled
                            ? 'translate-x-5 bg-[#10B981] shadow-[0_0_8px_#10B981]'
                            : 'translate-x-1 bg-slate-500'
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(src)}
                      title={a.common.delete}
                      className="cursor-pointer rounded-lg border border-white/10 bg-[#05070A] p-1.5 text-rose-400 hover:border-rose-500/50 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sticky GitHub Actions Engine Control Card */}
        <div className="card-featured rounded-3xl p-6 xl:sticky xl:top-20 xl:col-span-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00E5FF]">
              <GitBranch className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display truncate text-base font-bold text-white">
                {a.sources.actionsTitle}
              </h2>
              <p dir="ltr" className="font-mono-tech truncate text-[10px] text-slate-400">
                {a.sources.actionsSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={triggering}
            onClick={handleTriggerScan}
            className="btn-arctic mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold disabled:opacity-50"
          >
            {triggering ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
            <span>{a.sources.triggerScan}</span>
          </button>

          <div className="mt-5 overflow-hidden rounded-2xl border border-white/10 bg-[#05070A]">
            {!workflowAvailable ? (
              <div className="p-4 text-xs leading-relaxed text-amber-200/90">
                {a.sources.workflowMissing}
              </div>
            ) : runs.length === 0 ? (
              <div className="p-4 text-xs leading-relaxed text-slate-400">
                {a.sources.noRuns}
              </div>
            ) : (
              <div className="divide-y divide-white/6">
                {runs.map((run) => (
                  <div key={run.id} className="space-y-1.5 px-4 py-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {run.conclusion === 'success' ? (
                          <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                        ) : run.conclusion === 'failure' ? (
                          <XCircle className="h-4 w-4 text-rose-400" />
                        ) : (
                          <Clock className="h-4 w-4 animate-pulse text-[#00E5FF]" />
                        )}
                        <span dir="ltr" className="font-mono-tech font-bold text-white">
                          #{run.id}
                        </span>
                      </div>
                      <a
                        href={run.html_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00E5FF] hover:underline"
                      >
                        {a.sources.viewLogs} <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span className="font-mono-tech uppercase">
                        {run.status}
                        {run.conclusion ? ` • ${run.conclusion}` : ''}
                      </span>
                      <span className="font-mono-tech">
                        {new Intl.DateTimeFormat(localeTag, {
                          month: 'short',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        }).format(new Date(run.created_at))}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add Source Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setAddOpen(false)}
        >
          <form
            onSubmit={handleAddSource}
            onClick={(e) => e.stopPropagation()}
            className="card-featured w-full max-w-md space-y-4 rounded-2xl p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                {a.sources.modalAddTitle}
              </h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="cursor-pointer text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="font-mono-tech mb-1 block text-[10px] text-slate-400 uppercase">
                {a.sources.fieldName}
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#05070A] px-3.5 py-2.5 text-xs text-white focus:border-[#00E5FF]/55 focus:outline-none"
              />
            </div>

            <div>
              <label className="font-mono-tech mb-1 block text-[10px] text-slate-400 uppercase">
                {a.sources.fieldUrl}
              </label>
              <input
                type="url"
                dir="ltr"
                required
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://raw.githubusercontent.com/..."
                className="font-mono-tech w-full rounded-xl border border-white/10 bg-[#05070A] px-3.5 py-2.5 text-xs text-white focus:border-[#00E5FF]/55 focus:outline-none"
              />
            </div>

            <div>
              <label className="font-mono-tech mb-1 block text-[10px] text-slate-400 uppercase">
                {a.sources.fieldTier}
              </label>
              <select
                value={newTier}
                onChange={(e) =>
                  setNewTier(e.target.value as 'russia_priority' | 'global_pool')
                }
                className="w-full rounded-xl border border-white/10 bg-[#05070A] px-3.5 py-2.5 text-xs text-white"
              >
                <option value="russia_priority">{a.sources.tierRu}</option>
                <option value="global_pool">{a.sources.tierGlobal}</option>
              </select>
            </div>

            <div>
              <label className="font-mono-tech mb-1 block text-[10px] text-slate-400 uppercase">
                {a.sources.fieldNotes}
              </label>
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#05070A] px-3.5 py-2.5 text-xs text-white focus:border-[#00E5FF]/55 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="cursor-pointer rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300"
              >
                {a.common.cancel}
              </button>
              <button
                type="submit"
                className="btn-arctic cursor-pointer rounded-xl px-4 py-2 text-xs font-bold"
              >
                {a.sources.addToList}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-card w-full max-w-sm rounded-2xl border border-rose-500/35 p-6"
          >
            <h3 className="font-display text-base font-bold text-rose-200">
              {a.sources.modalDeleteTitle}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              <strong className="text-white">{deleteTarget.name}</strong> — {a.sources.modalDeleteDesc}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="cursor-pointer rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300"
              >
                {a.common.cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white"
              >
                {a.sources.remove}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
