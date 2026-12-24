import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Globe2,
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
  const [relayUrl, setRelayUrl] = useState('');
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
        setRelayUrl(data.sub_relay_url || '');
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
        sub_relay_url: relayUrl.trim(),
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
        <h1 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          {a.settings.title}
        </h1>
        <p className="mt-1 text-xs text-slate-300 sm:text-sm">{a.settings.subtitle}</p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#181A20] py-16 text-center">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-slate-300" />
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSubmit}
            className="relative space-y-5 overflow-hidden rounded-2xl border border-white/[0.09] bg-[#181A20] p-6 sm:p-7 lg:col-span-7"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
            />

            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-5">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.03] text-[#10B981]">
                  <ShoppingBag className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    {a.settings.storeTitle}
                  </h2>
                  <p className="text-xs text-slate-300">{a.settings.storeSubtitle}</p>
                </div>
              </div>
              <img
                src="/assets/ggsel-logo.png"
                alt="ggsel"
                className="hidden h-5 rounded bg-white/95 px-2 py-0.5 object-contain sm:block"
              />
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#111216] p-4">
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-medium text-zinc-200">
                  {a.settings.url1mLabel}
                </label>
                <span dir="ltr" className="font-mono-tech rounded border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] font-semibold text-white">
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
                  className="font-mono-tech flex-1 rounded-lg border border-white/[0.09] bg-[#1D2028] px-3.5 py-2.5 text-xs text-white focus:border-white/25 focus:outline-none"
                />
                <a
                  href={url1m}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary inline-flex items-center rounded-lg px-3"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-slate-300" />
                </a>
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.09] bg-[#111216] p-4">
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-medium text-zinc-200">
                  {a.settings.url3mLabel}
                </label>
                <span dir="ltr" className="font-mono-tech rounded border border-[#2DD4BF]/25 bg-[#2DD4BF]/10 px-2 py-0.5 text-[11px] font-semibold text-[#2DD4BF]">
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
                  className="font-mono-tech flex-1 rounded-lg border border-white/[0.09] bg-[#1D2028] px-3.5 py-2.5 text-xs text-white focus:border-white/25 focus:outline-none"
                />
                <a
                  href={url3m}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary inline-flex items-center rounded-lg px-3"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-slate-300" />
                </a>
              </div>
            </div>

            {/* Russia Anti-TSPU Subscription Relay URL (*.deno.dev / custom domain) */}
            <div className="rounded-xl border border-[#2DD4BF]/25 bg-[#111216] p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Globe2 className="h-3.5 w-3.5 text-[#2DD4BF]" />
                  <span>Russia Anti-Block Subscription Relay URL</span>
                </label>
                <span className="font-mono-tech rounded border border-[#2DD4BF]/25 bg-[#2DD4BF]/10 px-2 py-0.5 text-[10px] font-semibold text-[#5EEAD4]">
                  RU NO-VPN REFRESH
                </span>
              </div>
              <p className="mb-2.5 text-[11px] leading-relaxed text-slate-400">
                Russian ISPs (MTS, MGTS, Dom.ru) block direct TLS handshakes to *.pages.dev. Paste
                your free Deno Deploy URL (relay/deno-sub-relay.ts) or custom non-Cloudflare domain
                here so Happ refreshes in ~200ms inside Russia without VPN.
              </p>
              <div className="flex gap-2">
                <input
                  type="url"
                  dir="ltr"
                  value={relayUrl}
                  onChange={(e) => setRelayUrl(e.target.value)}
                  placeholder="https://nullgate-sub.deno.dev"
                  className="font-mono-tech flex-1 rounded-lg border border-white/[0.09] bg-[#1D2028] px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:border-[#2DD4BF]/50 focus:outline-none"
                />
                {relayUrl.trim() && (
                  <a
                    href={`${relayUrl.trim().replace(/\/+$/, '')}/relay-health`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary inline-flex items-center rounded-lg px-3"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-slate-300" />
                  </a>
                )}
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            {savedMsg && (
              <div className="flex items-center gap-2 rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-4 py-2.5 text-xs font-medium text-[#6ee7b7]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{savedMsg}</span>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="btn-primary inline-flex cursor-pointer items-center gap-2 rounded-lg px-5 py-2.5 text-xs font-semibold disabled:opacity-45"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>{a.settings.saveBtn}</span>
              </button>
            </div>
          </form>

          {/* Engine Telemetry Card */}
          {settings && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#181A20] p-6 lg:col-span-5">
              <div className="flex items-center gap-3 border-b border-white/[0.08] pb-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.03] text-[#2DD4BF]">
                  <Activity className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-semibold text-white">
                    {a.settings.telemetryTitle}
                  </h2>
                  <p className="text-xs text-slate-300">{a.settings.telemetrySubtitle}</p>
                </div>
              </div>

              <div className="mt-4 rounded-lg border border-white/[0.08] bg-[#111216] px-4 py-3 text-xs">
                <span className="text-slate-400">{a.settings.lastScan}: </span>
                <span className="font-mono-tech font-medium text-white">
                  {settings.last_scan_at > 0
                    ? new Intl.DateTimeFormat(localeTag, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(settings.last_scan_at * 1000))
                    : a.settings.neverSynced}
                </span>
              </div>

              {/* Unified Hairline Telemetry Grid */}
              <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.07]">
                {[
                  { label: a.settings.statScanned, val: String(stats.scanned ?? 0), accent: 'text-white' },
                  { label: a.settings.statVerified, val: String(stats.verified ?? 0), accent: 'text-[#2DD4BF]' },
                  { label: a.settings.statRu, val: String(stats.ru_verified ?? 0), accent: 'text-[#10B981]' },
                  { label: a.settings.statGemini, val: String(stats.gemini_verified ?? 0), accent: 'text-[#10B981]' },
                  { label: a.settings.statActive, val: String(stats.active ?? 0), accent: 'text-[#2DD4BF]' },
                  { label: a.settings.statStatus, val: String(stats.status ?? 'pending').toUpperCase(), accent: 'text-amber-300' },
                ].map((m) => (
                  <div key={m.label} className="bg-[#111216] p-3.5">
                    <div className="text-[10px] font-medium text-slate-400">{m.label}</div>
                    <div dir="ltr" className={`font-mono-tech mt-1 text-lg font-semibold ${m.accent}`}>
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
                    className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-white/[0.08] bg-[#111216] px-3.5 py-2 text-[11px] font-medium text-slate-300 transition hover:text-white"
                  >
                    <span>{a.settings.rawJsonToggle}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${showRaw ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {showRaw && (
                    <pre
                      dir="ltr"
                      className="font-mono-tech mt-2 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#111216] p-3 text-[11px] text-slate-300"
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
