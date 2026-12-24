import { AnimatePresence, motion } from 'framer-motion';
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

  return (
    <AnimatePresence>
      {plan && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-card relative w-full max-w-md rounded-2xl border border-[#10B981]/30 p-6 shadow-2xl shadow-black/75 sm:p-7"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label={t.pricing.modal.close}
              className="absolute top-4 right-4 rounded-lg p-1.5 text-slate-400 transition hover:bg-white/5 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#10B981]/30 bg-[#10B981]/10">
                <GgselHexIcon className="h-7 w-7" />
              </div>
              <div>
                <h3 className="font-display text-lg font-semibold text-white">
                  {t.pricing.modal.title}
                </h3>
                <p className="text-xs text-slate-400">
                  {t.pricing.modal.subtitle}{' '}
                  <span className="font-semibold text-white">
                    {plan.name} — {plan.price}
                  </span>
                </p>
              </div>
            </div>

            <div className="mb-5 flex items-center justify-between rounded-xl border border-white/10 bg-[#05070A]/80 px-4 py-3">
              <div>
                <div className="text-xs uppercase tracking-wider text-slate-400">NULLGATE VPN</div>
                <div className="font-display text-base font-semibold text-white">
                  {plan.name}{' '}
                  <span className="text-xs font-normal text-slate-400">{plan.period}</span>
                </div>
              </div>
              <div className="font-mono-tech text-xl font-bold text-[#00E5FF]">{plan.price}</div>
            </div>

            <a
              href={plan.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#10B981] px-5 py-3.5 text-sm font-semibold text-[#05070A] shadow-[0_0_30px_-6px_rgba(16,185,129,0.6)] transition hover:bg-[#22c993]"
            >
              <GgselHexIcon className="h-5 w-5 [&_path]:stroke-[#05070A]" />
              <span>{t.pricing.modal.payBtn}</span>
              <ExternalLink className="h-4 w-4" />
            </a>

            <div className="mt-4 flex items-center justify-center gap-2 opacity-75">
              <img
                src="/assets/ggsel-logo.png"
                alt="ggsel"
                className="h-5 rounded bg-white/95 px-2 py-0.5 object-contain"
              />
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
                SBP • Mir • Visa/MC • Crypto
              </span>
            </div>

            <div className="mt-5 rounded-xl border border-[#00E5FF]/15 bg-[#00E5FF]/[0.04] p-4">
              <div className="mb-1 text-xs font-semibold text-[#00E5FF]">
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
              className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-xs font-medium text-slate-200 transition hover:border-[#00E5FF]/40 hover:bg-white/[0.06]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#00E5FF]" />
              <span>{t.pricing.modal.haveCodeBtn}</span>
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
