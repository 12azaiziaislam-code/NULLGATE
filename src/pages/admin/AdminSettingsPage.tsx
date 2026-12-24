import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, ExternalLink, Loader2, Save, ShoppingBag } from 'lucide-react';
import { adminApi, type AdminSettings } from '../../lib/adminApi';

export function AdminSettingsPage() {
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [url1m, setUrl1m] = useState('');
  const [url3m, setUrl3m] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      setSavedMsg('Store checkout URLs updated live across Landing Page and Profile renewal buttons.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Store & ggsel Settings</h1>
        <p className="text-xs text-slate-400">
          Update your live ggsel product checkout URLs instantly without redeploying Cloudflare Pages.
        </p>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-white/8 bg-[#090D14] py-12 text-center">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#00E5FF]" />
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-white/8 bg-[#090D14] p-6"
        >
          <div className="flex items-center gap-3 border-b border-white/8 pb-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">
                ggsel Product Checkout URLs
              </h2>
              <p className="text-xs text-slate-400">
                Linked directly from the Pricing checkout modal and expired Profile renewal buttons.
              </p>
            </div>
          </div>

          <div>
            <label className="font-mono-tech mb-1.5 block text-[11px] font-medium text-slate-300">
              1 Month Plan (170 ₽) — ggsel Product URL
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                required
                value={url1m}
                onChange={(e) => setUrl1m(e.target.value)}
                placeholder="https://ggsel.net/catalog/product/..."
                className="font-mono-tech flex-1 rounded-xl border border-white/10 bg-[#05070A] px-3.5 py-2.5 text-xs text-white focus:border-[#00E5FF]/50 focus:outline-none"
              />
              <a
                href={url1m}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-xl border border-white/10 bg-[#05070A] px-3 text-slate-400 hover:text-[#00E5FF]"
                title="Test URL"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div>
            <label className="font-mono-tech mb-1.5 block text-[11px] font-medium text-slate-300">
              3 Months Plan (450 ₽) — ggsel Product URL
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                required
                value={url3m}
                onChange={(e) => setUrl3m(e.target.value)}
                placeholder="https://ggsel.net/catalog/product/..."
                className="font-mono-tech flex-1 rounded-xl border border-white/10 bg-[#05070A] px-3.5 py-2.5 text-xs text-white focus:border-[#00E5FF]/50 focus:outline-none"
              />
              <a
                href={url3m}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-xl border border-white/10 bg-[#05070A] px-3 text-slate-400 hover:text-[#00E5FF]"
                title="Test URL"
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
            <div className="flex items-center gap-2 rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 px-4 py-2.5 text-xs text-[#6ee7b7]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{savedMsg}</span>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#00E5FF] px-5 py-2.5 text-xs font-semibold text-[#05070A] shadow-[0_0_24px_-6px_rgba(0,229,255,0.65)] hover:bg-[#33ecff] disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              <span>Save Store Settings</span>
            </button>
          </div>
        </form>
      )}

      {/* Last Scan Telemetry Snapshot */}
      {settings && (
        <div className="rounded-2xl border border-white/8 bg-[#090D14] p-5">
          <div className="font-mono-tech text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
            Last Engine Sync Telemetry
          </div>
          <div className="font-mono-tech mt-2 text-xs text-slate-300">
            Last Scan:{' '}
            <span className="text-[#00E5FF]">
              {settings.last_scan_at > 0
                ? new Date(settings.last_scan_at * 1000).toLocaleString()
                : 'Never synced yet'}
            </span>
          </div>
          {settings.last_scan_stats && (
            <pre className="font-mono-tech mt-3 overflow-x-auto rounded-xl border border-white/8 bg-[#05070A] p-3 text-[11px] text-slate-400">
              {JSON.stringify(settings.last_scan_stats, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
