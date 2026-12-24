import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock, Terminal } from 'lucide-react';
import { adminApi } from '../../lib/adminApi';

export function AdminLoginPage() {
  const navigate = useNavigate();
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
      <div className="arctic-grid pointer-events-none absolute inset-0 opacity-45" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 h-[420px] w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#00E5FF]/10 blur-[120px]"
      />

      <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#0A0E15]/95 p-7 shadow-2xl shadow-black/80 backdrop-blur-xl sm:p-8">
        <div className="mb-6 flex items-center justify-between border-b border-white/8 pb-5">
          <div className="flex items-center gap-3">
            <img
              src="/icons/logo.png"
              alt="NULLGATE"
              className="h-9 w-9 object-contain drop-shadow-[0_0_12px_rgba(0,229,255,0.4)]"
            />
            <div>
              <div className="font-mono-tech text-sm font-bold tracking-[0.14em] text-white">
                NULLGATE <span className="text-[#00E5FF]">// CMD</span>
              </div>
              <div className="font-mono-tech text-[10px] tracking-[0.16em] text-slate-500">
                MISSION CONTROL VAULT
              </div>
            </div>
          </div>
          <span className="font-mono-tech inline-flex items-center gap-1 rounded-md border border-[#00E5FF]/25 bg-[#00E5FF]/10 px-2 py-1 text-[10px] font-semibold text-[#00E5FF]">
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
              Operator Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="admin-password"
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Enter admin vault key..."
                autoFocus
                autoComplete="current-password"
                className="font-mono-tech w-full rounded-xl border border-white/10 bg-[#05070A] py-3 pr-11 pl-10 text-sm text-white placeholder:text-slate-600 focus:border-[#00E5FF]/60 focus:ring-2 focus:ring-[#00E5FF]/20 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label="Toggle visibility"
                className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-slate-500 transition hover:text-slate-200"
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !password.trim()}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-5 py-3 text-sm font-semibold text-[#05070A] shadow-[0_0_28px_-6px_rgba(0,229,255,0.65)] transition hover:bg-[#33ecff] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Verifying credentials...</span>
              </>
            ) : (
              <>
                <span>Enter Command Center</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-white/8 pt-4 text-xs text-slate-500">
          <Link to="/" className="transition hover:text-[#00E5FF]">
            ← Return to Public Site
          </Link>
          <span className="font-mono-tech text-[10px]">HMAC-SHA256 • HttpOnly</span>
        </div>
      </div>
    </div>
  );
}
