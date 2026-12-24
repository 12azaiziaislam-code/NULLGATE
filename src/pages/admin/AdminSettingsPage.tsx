import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Loader2,
  Save,
  ShoppingBag,
} from 'lucide-react';
import { adminApi, type AdminSettings } from '../../lib/adminApi';
import { useI18n } from '../../lib/i18n';
import { useAdminT } from '../../lib/locales/adminDict';

export function AdminSettingsPage() {
  const { localeTag } = useI18n();
  const a = useAdminT();

  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [url1m, setUrl1m] = useState('');
  const [url3m, setUrl3m] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showRaw, setShowRaw] = useState(false);

  useEffect(() => {
    adminApi
      .getSettings()
      .then((data) => {
        setSettings(data);
        setUrl1m(data.ggsel_url_1m);
        setUrl3m(data.ggsel_url_3m);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load settings'))
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      await adminApi.saveSettings({
        ggsel_url_1m: url1m.trim(),
        ggsel_url_3m: url3m.trim(),
      });
      setSavedMsg(a.settings.savedOk);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const stats = (settings?.last_scan_stats || {}) as Record<string, unknown>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-metallic text-2xl font-bold sm:text-3xl">
          {a.settings.title}
        </h1>
        <p className="mt-1 text-xs text-slate-400 sm:text-sm">{a.settings.subtitle}</p>
      </div>

      {loading ? (
        <div className="glass-card rounded-2xl py-16 text-center">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#00E5FF]" />
        </div>
      ) : (
        /* Full-width balanced 12-col layout: 7 cols Store Form + 5 cols Visual Telemetry */
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSubmit}
            className="card-featured space-y-5 rounded-3xl p-6 sm:p-7 lg:col-span-7"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/8 pb-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 text-[#10B981]">
                  <ShoppingBag className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    {a.settings.storeTitle}
                  </h2>
                  <p className="text-xs text-slate-400">{a.settings.storeSubtitle}</p>
                </div>
              </div>
              <img
                src="/assets/ggsel-logo.png"
                alt="ggsel"
                className="hidden h-6 rounded bg-white/95 px-2 py-0.5 object-contain sm:block"
              />
            </div>

            <div className="rounded-2xl border border-white/8 bg-[#05070A]/80 p-4">
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-200">
                  {a.settings.url1mLabel}
                </label>
                <span dir="ltr" className="font-mono-tech rounded bg-white/[0.06] px-2 py-0.5 text-[11px] font-bold text-white">
                  170 ₽
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="url"
                  dir="ltr"
                  required
                  value={url1m}
                  onChange={(e) => setUrl1m(e.target.value)}
                  placeholder="https://ggsel.net/catalog/product/..."
                  className="font-mono-tech flex-1 rounded-xl border border-white/10 bg-[#0B1018] px-3.5 py-2.5 text-xs text-white focus:border-[#00E5FF]/55 focus:outline-none"
                />
                <a
                  href={url1m}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-xl border border-white/10 bg-[#0B1018] px-3 text-slate-400 transition hover:border-[#00E5FF]/45 hover:text-[#00E5FF]"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>

            <div className="rounded-2xl border border-[#00E5FF]/20 bg-[#00E5FF]/[0.03] p-4">
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-200">
                  {a.settings.url3mLabel}
                </label>
                <span dir="ltr" className="font-mono-tech rounded bg-[#00E5FF]/15 px-2 py-0.5 text-[11px] font-bold text-[#00E5FF]">
                  450 ₽
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="url"
                  dir="ltr"
                  required
                  value={url3m}
                  onChange={(e) => setUrl3m(e.target.value)}
                  placeholder="https://ggsel.net/catalog/product/..."
                  className="font-mono-tech flex-1 rounded-xl border border-white/10 bg-[#0B1018] px-3.5 py-2.5 text-xs text-white focus:border-[#00E5FF]/55 focus:outline-none"
                />
                <a
                  href={url3m}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-xl border border-white/10 bg-[#0B1018] px-3 text-slate-400 transition hover:border-[#00E5FF]/45 hover:text-[#00E5FF]"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            {savedMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 px-4 py-2.5 text-xs font-medium text-[#6ee7b7]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{savedMsg}</span>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="btn-arctic inline-flex cursor-pointer items-center gap-2 rounded-xl px-6 py-3 text-xs font-bold disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>{a.settings.saveBtn}</span>
              </button>
            </div>
          </form>

          {/* Visual Engine Telemetry Dashboard Card */}
          {settings && (
            <div className="glass-card rounded-3xl p-6 lg:col-span-5">
              <div className="flex items-center gap-3 border-b border-white/8 pb-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/30 bg-[#00E5FF]/12 text-[#00E5FF]">
                  <Activity className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    {a.settings.telemetryTitle}
                  </h2>
                  <p className="text-xs text-slate-400">{a.settings.telemetrySubtitle}</p>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-white/8 bg-[#05070A] px-4 py-3 text-xs">
                <span className="text-slate-400">{a.settings.lastScan}: </span>
                <span className="font-mono-tech font-semibold text-[#00E5FF]">
                  {settings.last_scan_at > 0
                    ? new Intl.DateTimeFormat(localeTag, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(settings.last_scan_at * 1000))
                    : a.settings.neverSynced}
                </span>
              </div>

              {/* Clean Metric Grid instead of Raw JSON Dump */}
              <div className="mt-4 grid grid-cols-2 gap-3">
                {[
                  { label: a.settings.statScanned, val: String(stats.scanned ?? 0), accent: 'text-white' },
                  { label: a.settings.statVerified, val: String(stats.verified ?? 0), accent: 'text-[#00E5FF]' },
                  { label: a.settings.statRu, val: String(stats.ru_verified ?? 0), accent: 'text-[#10B981]' },
                  { label: a.settings.statGemini, val: String(stats.gemini_verified ?? 0), accent: 'text-[#10B981]' },
                  { label: a.settings.statActive, val: String(stats.active ?? 0), accent: 'text-[#00E5FF]' },
                  { label: a.settings.statStatus, val: String(stats.status ?? 'pending').toUpperCase(), accent: 'text-amber-300' },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-xl border border-white/8 bg-[#05070A]/85 p-3.5"
                  >
                    <div className="text-[10px] font-medium text-slate-500">{m.label}</div>
                    <div dir="ltr" className={`font-mono-tech mt-1 text-lg font-bold ${m.accent}`}>
                      {m.val}
                    </div>
                  </div>
                ))}
              </div>

              {settings.last_scan_stats && (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => setShowRaw((v) => !v)}
                    className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/8 bg-[#05070A] px-3.5 py-2 text-[11px] font-medium text-slate-400 hover:text-white"
                  >
                    <span>{a.settings.rawJsonToggle}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${showRaw ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {showRaw && (
                    <pre
                      dir="ltr"
                      className="font-mono-tech mt-2 overflow-x-auto rounded-xl border border-white/8 bg-[#040609] p-3 text-[11px] text-slate-400"
                    >
                      {JSON.stringify(settings.last_scan_stats, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
