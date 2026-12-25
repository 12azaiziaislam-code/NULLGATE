import { ExternalLink, KeyRound, ShieldCheck, X } from 'lucide-react';
import { useI18n } from '../lib/i18n';

export interface SelectedCheckoutPlan {
  id: '1m' | '3m';
  name: string;
  price: string;
  period: string;
  url: string;
}

interface GgselCheckoutModalProps {
  plan: SelectedCheckoutPlan | null;
  onClose: () => void;
  onOpenActivate: () => void;
}

function GgselHexIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <path
        d="M20 3L35 11.5V28.5L20 37L5 28.5V11.5L20 3Z"
        stroke="#22C55E"
        strokeWidth="3.5"
        strokeLinejoin="round"
        fill="rgba(16, 185, 129, 0.14)"
      />
      <path
        d="M27.5 16.2C25.9 13.7 23.1 12.2 20 12.2C15.4 12.2 11.8 15.7 11.8 20C11.8 24.3 15.4 27.8 20 27.8C24.2 27.8 27.4 25.1 27.9 21H20.4"
        stroke="#4ADE80"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function GgselCheckoutModal({
  plan,
  onClose,
  onOpenActivate,
}: GgselCheckoutModalProps) {
  const { t } = useI18n();
  if (!plan) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md overflow-hidden rounded-2xl border border-white/[0.12] bg-[#181A20] p-6 shadow-[0_32px_80px_-20px_rgba(0,0,0,0.95)] sm:p-7"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#10B981]/50 to-transparent"
        />

        <button
          type="button"
          onClick={onClose}
          aria-label={t.pricing.modal.close}
          className="absolute top-4 end-4 cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#10B981]/25 bg-[#10B981]/10">
            <GgselHexIcon className="h-6 w-6" />
          </div>
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              {t.pricing.modal.title}
            </h3>
            <p className="text-xs text-slate-300">
              {t.pricing.modal.subtitle}{' '}
              <span className="font-medium text-zinc-200">
                {plan.name} · {plan.price}
              </span>
            </p>
          </div>
        </div>

        <div className="mb-5 flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#111216] px-4 py-3.5">
          <div>
            <div className="font-mono-tech text-[10px] tracking-[0.14em] text-slate-400 uppercase">
              NULLGATE SUBSCRIPTION
            </div>
            <div className="font-display mt-0.5 text-sm font-semibold text-white">
              {plan.name}{' '}
              <span className="text-xs font-normal text-slate-300">{plan.period}</span>
            </div>
          </div>
          <div dir="ltr" className="font-mono-tech text-xl font-semibold text-white">
            {plan.price}
          </div>
        </div>

        <a
          href={plan.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full items-center justify-center gap-2.5 rounded-lg bg-[#10B981] px-5 py-3 text-sm font-semibold text-[#111216] transition hover:bg-[#19c78c]"
        >
          <GgselHexIcon className="h-5 w-5 [&_path]:stroke-[#111216]" />
          <span>{t.pricing.modal.payBtn}</span>
          <ExternalLink className="h-4 w-4" />
        </a>

        <div className="mt-4 flex items-center justify-center gap-2.5">
          <img
            src="/assets/ggsel-logo.png"
            alt="ggsel"
            className="h-5 rounded bg-white/95 px-2 py-0.5 object-contain"
          />
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
            SBP • Mir • Visa/MC • Crypto
          </span>
        </div>

        <div className="mt-5 rounded-xl border border-white/[0.08] bg-white/[0.025] p-4">
          <div className="mb-1 text-xs font-medium text-white">
            {t.pricing.modal.instructionTitle}
          </div>
          <p className="text-xs leading-relaxed text-slate-300">
            {t.pricing.modal.instructionBody}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenActivate();
          }}
          className="btn-secondary mt-3.5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-medium"
        >
          <KeyRound className="h-3.5 w-3.5 text-slate-300" />
          <span>{t.pricing.modal.haveCodeBtn}</span>
        </button>
      </div>
    </div>
  );
}
