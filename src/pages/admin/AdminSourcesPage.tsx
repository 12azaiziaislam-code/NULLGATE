import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitBranch,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  adminApi,
  type AdminSourceEntry,
  type WorkflowRunInfo,
} from '../../lib/adminApi';

export function AdminSourcesPage() {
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

  // Add Source Modal
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newTier, setNewTier] = useState<'russia_priority' | 'global_pool'>('russia_priority');
  const [newNotes, setNewNotes] = useState('');

  // Delete confirmation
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
      const sorted = [...res.sources].sort((a, b) => a.priority - b.priority);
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
      showToast(`Synced data/sources.json to GitHub (${res.commit_sha.slice(0, 7)})`);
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
      setError(err instanceof Error ? err.message : 'Failed to trigger GitHub Actions scan');
    } finally {
      setTriggering(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-white">
              GitHub Sources Manager
            </h1>
            <span className="font-mono-tech rounded-lg border border-white/10 bg-[#0A0E15] px-2.5 py-1 text-[11px] text-[#00E5FF]">
              {repo}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Live bidirectional sync with <code className="text-slate-300">data/sources.json</code> and GitHub Actions Auto-Rotation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#00E5FF]/40"
          >
            <Plus className="h-3.5 w-3.5 text-[#00E5FF]" />
            <span>Add Source</span>
          </button>

          <button
            type="button"
            disabled={!dirty || saving}
            onClick={handleSaveToGithub}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              dirty
                ? 'bg-[#10B981] text-[#05070A] shadow-[0_0_24px_-6px_rgba(16,185,129,0.65)] hover:bg-[#22c993]'
                : 'border border-white/10 bg-white/[0.03] text-slate-500'
            } disabled:cursor-not-allowed`}
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>{dirty ? 'Save & Sync to GitHub' : 'Synced'}</span>
          </button>

          <button
            type="button"
            onClick={loadSources}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-[#0A0E15] px-3 py-2 text-xs text-slate-300 hover:border-[#00E5FF]/40"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#00E5FF]" />
          </button>
        </div>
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
              View commit {commitInfo.sha.slice(0, 7)} <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Sources Registry List */}
      <div className="overflow-hidden rounded-2xl border border-white/8 bg-[#090D14]">
        <div className="flex items-center justify-between border-b border-white/8 bg-[#06090F] px-5 py-3">
          <span className="font-mono-tech text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
            data/sources.json ({sources.filter((s) => s.enabled).length}/{sources.length} enabled)
          </span>
          {dirty && (
            <span className="font-mono-tech text-[10px] font-semibold text-amber-300">
              ● UNSAVED CHANGES
            </span>
          )}
        </div>

        {loading ? (
          <div className="py-12 text-center">
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#00E5FF]" />
          </div>
        ) : (
          <div className="divide-y divide-white/6">
            {sources.map((src, idx) => (
              <div
                key={src.id}
                className={`flex flex-col gap-3 px-5 py-4 transition hover:bg-white/[0.02] md:flex-row md:items-center md:justify-between ${
                  src.enabled ? '' : 'opacity-55'
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="font-mono-tech mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#05070A] text-xs font-bold text-[#00E5FF]">
                    #{src.priority}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-semibold text-white">
                        {src.name}
                      </span>
                      <span
                        className={`font-mono-tech rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          src.tier === 'russia_priority'
                            ? 'border border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00E5FF]'
                            : 'border border-white/10 bg-white/[0.05] text-slate-300'
                        }`}
                      >
                        {src.tier === 'russia_priority' ? 'Russia Priority' : 'Global Pool'}
                      </span>
                    </div>
                    <div className="font-mono-tech mt-1 truncate text-[11px] text-slate-400">
                      {src.url}
                    </div>
                    {src.notes && (
                      <div className="mt-1 text-[11px] text-slate-500">{src.notes}</div>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {/* Reorder Up/Down */}
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    title="Move priority up"
                    className="cursor-pointer rounded-lg border border-white/10 bg-[#05070A] p-1.5 text-slate-300 hover:border-[#00E5FF]/40 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sources.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    title="Move priority down"
                    className="cursor-pointer rounded-lg border border-white/10 bg-[#05070A] p-1.5 text-slate-300 hover:border-[#00E5FF]/40 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>

                  {/* Enable / Disable Switch */}
                  <button
                    type="button"
                    onClick={() => toggleEnabled(src.id)}
                    className={`font-mono-tech cursor-pointer rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition ${
                      src.enabled
                        ? 'border-[#10B981]/35 bg-[#10B981]/15 text-[#6ee7b7]'
                        : 'border-white/10 bg-[#05070A] text-slate-400'
                    }`}
                  >
                    {src.enabled ? 'ENABLED' : 'DISABLED'}
                  </button>

                  {/* Delete */}
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(src)}
                    title="Delete source"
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

      {/* Live GitHub Actions Control Panel */}
      <div className="rounded-2xl border border-[#00E5FF]/20 bg-[#090D14] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#00E5FF]/30 bg-[#00E5FF]/10 text-[#00E5FF]">
              <GitBranch className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">
                GitHub Actions — Auto-Rotation Engine
              </h2>
              <p className="font-mono-tech text-[11px] text-slate-400">
                .github/workflows/auto-rotate.yml • Hourly Cron + Manual Dispatch
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={triggering}
            onClick={handleTriggerScan}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#00E5FF] px-4 py-2.5 text-xs font-semibold text-[#05070A] shadow-[0_0_24px_-6px_rgba(0,229,255,0.65)] hover:bg-[#33ecff] disabled:opacity-50"
          >
            {triggering ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            <span>Trigger Scan Now</span>
          </button>
        </div>

        <div className="mt-5 overflow-hidden rounded-xl border border-white/8 bg-[#05070A]">
          {!workflowAvailable ? (
            <div className="p-4 text-xs text-slate-400">
              Workflow <code className="text-[#00E5FF]">auto-rotate.yml</code> not detected yet on
              GitHub Actions, or no runs have been recorded yet.
            </div>
          ) : runs.length === 0 ? (
            <div className="p-4 text-xs text-slate-400">
              No workflow runs yet. Click &ldquo;Trigger Scan Now&rdquo; to launch the first scan.
            </div>
          ) : (
            <div className="divide-y divide-white/6">
              {runs.map((run) => (
                <div
                  key={run.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    {run.conclusion === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                    ) : run.conclusion === 'failure' ? (
                      <XCircle className="h-4 w-4 text-rose-400" />
                    ) : (
                      <Clock className="h-4 w-4 animate-pulse text-[#00E5FF]" />
                    )}
                    <span className="font-mono-tech font-semibold text-white">
                      #{run.id}
                    </span>
                    <span className="font-mono-tech rounded bg-white/[0.06] px-2 py-0.5 text-[10px] uppercase text-slate-300">
                      {run.status}
                      {run.conclusion ? ` • ${run.conclusion}` : ''}
                    </span>
                    <span className="font-mono-tech text-[11px] text-slate-500">
                      {run.event}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono-tech text-[11px] text-slate-400">
                      {new Date(run.created_at).toLocaleString()}
                    </span>
                    <a
                      href={run.html_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#00E5FF] hover:underline"
                    >
                      Logs <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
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
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#00E5FF]/30 bg-[#090E16] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Add VLESS Source</h3>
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
                Source Name
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Custom RU Reality Feed"
                className="w-full rounded-xl border border-white/10 bg-[#05070A] px-3.5 py-2.5 text-xs text-white focus:border-[#00E5FF]/50 focus:outline-none"
              />
            </div>

            <div>
              <label className="font-mono-tech mb-1 block text-[10px] text-slate-400 uppercase">
                Raw Subscription URL
              </label>
              <input
                type="url"
                required
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://raw.githubusercontent.com/..."
                className="font-mono-tech w-full rounded-xl border border-white/10 bg-[#05070A] px-3.5 py-2.5 text-xs text-white focus:border-[#00E5FF]/50 focus:outline-none"
              />
            </div>

            <div>
              <label className="font-mono-tech mb-1 block text-[10px] text-slate-400 uppercase">
                Priority Tier
              </label>
              <select
                value={newTier}
                onChange={(e) =>
                  setNewTier(e.target.value as 'russia_priority' | 'global_pool')
                }
                className="w-full rounded-xl border border-white/10 bg-[#05070A] px-3.5 py-2.5 text-xs text-white"
              >
                <option value="russia_priority">Russia Priority</option>
                <option value="global_pool">Global Pool</option>
              </select>
            </div>

            <div>
              <label className="font-mono-tech mb-1 block text-[10px] text-slate-400 uppercase">
                Notes (Optional)
              </label>
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Carrier whitelist / SNI notes"
                className="w-full rounded-xl border border-white/10 bg-[#05070A] px-3.5 py-2.5 text-xs text-white focus:border-[#00E5FF]/50 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="cursor-pointer rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#05070A]"
              >
                Add to List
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
            className="w-full max-w-sm rounded-2xl border border-rose-500/35 bg-[#090E16] p-6"
          >
            <h3 className="font-display text-base font-bold text-rose-200">Remove Source?</h3>
            <p className="mt-1.5 text-xs text-slate-400">
              Remove <strong className="text-white">{deleteTarget.name}</strong> from your list?
              Click &ldquo;Save &amp; Sync to GitHub&rdquo; afterwards to commit the change.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="cursor-pointer rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
