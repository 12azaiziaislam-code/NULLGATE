import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock, Terminal } from 'lucide-react';
import { AuroraBackground } from '../../components/AuroraBackground';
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
      <div className="flex min-h-screen items-center justify-center bg-[#040609]">
        <Loader2 className="h-5 w-5 animate-spin text-[#00E5FF]" />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#040609] px-4 py-12 text-slate-100">
      <AuroraBackground />

      <div className="absolute top-4 end-4 z-20">
        <LanguageSwitcher compact />
      </div>

      <div className="card-featured relative w-full max-w-md rounded-3xl p-7 sm:p-8">
        <div className="mb-6 flex items-center justify-between border-b border-white/8 pb-5">
          <div className="flex items-center gap-3">
            <img
              src="/icons/logo.png"
              alt="NULLGATE"
              className="h-9 w-9 object-contain drop-shadow-[0_0_12px_rgba(0,229,255,0.45)]"
            />
            <div>
              <div dir="ltr" className="font-mono-tech text-sm font-bold tracking-[0.14em] text-white">
                NULLGATE <span className="text-[#00E5FF]">// CMD</span>
              </div>
              <div className="font-mono-tech text-[10px] tracking-[0.14em] text-slate-400">
                {t.admin.vaultSubtitle}
              </div>
            </div>
          </div>
          <span className="font-mono-tech inline-flex items-center gap-1 rounded-md border border-[#00E5FF]/30 bg-[#00E5FF]/12 px-2 py-1 text-[10px] font-semibold text-[#00E5FF]">
            <Terminal className="h-3 w-3" />
            AUTH
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="admin-password"
              className="font-mono-tech mb-1.5 block text-[11px] font-medium tracking-wider text-slate-400 uppercase"
            >
              {t.admin.operatorPassword}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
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
                className="font-mono-tech w-full rounded-xl border border-white/12 bg-[#05070A] py-3 ps-10 pe-11 text-sm text-white placeholder:text-slate-600 focus:border-[#00E5FF]/65 focus:ring-2 focus:ring-[#00E5FF]/20 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label="Toggle visibility"
                className="absolute top-1/2 end-3 -translate-y-1/2 cursor-pointer text-slate-500 transition hover:text-slate-200"
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3.5 py-2.5 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !password.trim()}
            className="btn-arctic flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50"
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

        <div className="mt-6 flex items-center justify-between border-t border-white/8 pt-4 text-xs text-slate-500">
          <Link to="/" className="transition hover:text-[#00E5FF]">
            {t.admin.returnHome}
          </Link>
          <span dir="ltr" className="font-mono-tech text-[10px]">
            HMAC-SHA256 • HttpOnly
          </span>
        </div>
      </div>
    </div>
  );
}
