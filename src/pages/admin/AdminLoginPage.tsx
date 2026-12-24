import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { adminApi } from '../../lib/adminApi';
import { useI18n } from '../../lib/i18n';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { t, dir } = useI18n();
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi
      .me()
      .then((ok) => {
        if (ok) navigate('/admin/users', { replace: true });
      })
      .finally(() => setChecking(false));
  }, [navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      await adminApi.login(password.trim());
      navigate('/admin/users', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1120]">
        <Loader2 className="h-5 w-5 animate-spin text-slate-300" />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0B1120] px-4 py-12 text-zinc-100">
      {/* Subtle architectural dot matrix (zero GPU blur cost) */}
      <div
        aria-hidden="true"
        className="dot-matrix pointer-events-none fixed inset-0 opacity-40"
        style={{
          maskImage: 'radial-gradient(ellipse 60% 55% at 50% 45%, black 15%, transparent 78%)',
          WebkitMaskImage: 'radial-gradient(ellipse 60% 55% at 50% 45%, black 15%, transparent 78%)',
        }}
      />

      <div className="absolute top-5 end-5 z-20">
        <LanguageSwitcher compact />
      </div>

      <div className="relative w-full max-w-[420px] overflow-hidden rounded-2xl border border-white/[0.1] bg-[#121C33] p-7 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.95)] sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
        />

        <div className="mb-7 flex items-center justify-between border-b border-slate-400/15 pb-5">
          <div className="flex items-center gap-3">
            <img
              src="/icons/logo.png"
              alt="NULLGATE"
              className="h-8 w-8 object-contain"
            />
            <div>
              <div dir="ltr" className="font-display text-sm font-semibold tracking-[0.14em] text-white">
                NULLGATE <span className="font-mono-tech text-xs font-normal text-slate-400">// CMD</span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {t.admin.vaultSubtitle}
              </div>
            </div>
          </div>
          <span
            dir="ltr"
            className="font-mono-tech rounded border border-white/[0.09] bg-white/[0.03] px-2 py-0.5 text-[10px] font-medium text-slate-300"
          >
            AUTH
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="admin-password"
              className="font-mono-tech mb-2 block text-[10px] font-medium tracking-[0.14em] text-slate-300 uppercase"
            >
              {t.admin.operatorPassword}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="admin-password"
                type={showPw ? 'text' : 'password'}
                dir="ltr"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={t.admin.passwordPlaceholder}
                autoFocus
                autoComplete="current-password"
                className="font-mono-tech w-full rounded-lg border border-white/[0.11] bg-[#0B1120] py-3 ps-10 pe-11 text-sm text-white placeholder:text-zinc-600 transition focus:border-white/30 focus:ring-2 focus:ring-white/[0.07] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label="Toggle visibility"
                className="absolute top-1/2 end-3 -translate-y-1/2 cursor-pointer text-slate-400 transition hover:text-zinc-200"
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !password.trim()}
            className="btn-primary flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{t.admin.verifying}</span>
              </>
            ) : (
              <>
                <span>{t.admin.enterBtn}</span>
                <ArrowRight className={`h-4 w-4 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-slate-400/15 pt-4 text-xs text-slate-400">
          <Link to="/" className="transition hover:text-white">
            {t.admin.returnHome}
          </Link>
          <span dir="ltr" className="font-mono-tech text-[10px] text-zinc-600">
            HMAC-SHA256 • HttpOnly
          </span>
        </div>
      </div>
    </div>
  );
}
