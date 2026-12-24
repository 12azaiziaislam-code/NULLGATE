import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, KeyRound, Loader2, X } from 'lucide-react';
import { redeemActivationCode } from '../lib/api';
import { useI18n } from '../lib/i18n';

interface ActivationFormProps {
  onSuccess?: () => void;
  compact?: boolean;
}

export function ActivationForm({ onSuccess, compact = false }: ActivationFormProps) {
  const { t, dir } = useI18n();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      setError(t.activation.placeholder);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await redeemActivationCode(trimmed);
      if (res.ok && res.data.success) {
        onSuccess?.();
        navigate(res.data.redirect || '/profile');
      } else {
        setError(res.data.error || 'Invalid activation code.');
      }
    } catch {
      setError('Connection error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-3">
      <div className={`flex flex-col gap-2.5 ${compact ? '' : 'sm:flex-row'}`}>
        <div className="relative flex-1">
          <KeyRound className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            dir="ltr"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              if (error) setError(null);
            }}
            placeholder={t.activation.placeholder}
            autoComplete="off"
            spellCheck={false}
            disabled={loading}
            className="font-mono-tech w-full rounded-lg border border-white/[0.11] bg-[#0B1120] py-3 ps-10 pe-4 text-sm tracking-[0.14em] text-white placeholder:text-zinc-600 transition focus:border-white/30 focus:ring-2 focus:ring-white/[0.07] focus:outline-none disabled:opacity-60"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="btn-primary inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{t.activation.submitting}</span>
            </>
          ) : (
            <>
              <span>{t.activation.submitBtn}</span>
              <ArrowRight className={`h-4 w-4 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      <p className="text-xs leading-relaxed text-slate-400">{t.activation.hint}</p>
    </form>
  );
}

interface ActivationModalProps {
  open: boolean;
  onClose: () => void;
}

export function ActivationModal({ open, onClose }: ActivationModalProps) {
  const { t } = useI18n();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-white/[0.12] bg-[#121C33] p-6 shadow-[0_32px_80px_-20px_rgba(0,0,0,0.95)] sm:p-7"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
        />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 end-4 cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-white">
            <KeyRound className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              {t.activation.modalTitle}
            </h3>
            <p className="text-xs text-slate-300">{t.activation.modalSubtitle}</p>
          </div>
        </div>

        <ActivationForm compact onSuccess={onClose} />
      </div>
    </div>
  );
}
