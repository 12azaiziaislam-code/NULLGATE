import { motion } from 'framer-motion';
import { CheckCircle2, Globe2, Shield, Split, Terminal } from 'lucide-react';
import { useI18n } from '../lib/i18n';

interface EngineShowcaseProps {
  activeServers: number;
  avgPing: number | null;
}

const DIRECT_TARGETS = [
  { domain: 'sberbank.ru / online.sberbank.ru', tag: 'BANK' },
  { domain: 'tbank.ru / vtb.ru / alfabank.ru', tag: 'BANK' },
  { domain: 'gosuslugi.ru / nalog.gov.ru', tag: 'GOV' },
  { domain: 'ozon.ru / wildberries.ru / avito.ru', tag: 'SHOP' },
  { domain: 'vk.com / yandex.ru / kinopoisk.ru', tag: 'RU' },
];

const PROXY_TARGETS = [
  { domain: 'gemini.google.com', tag: 'AI • 200 OK' },
  { domain: 'chatgpt.com / claude.ai', tag: 'AI' },
  { domain: 'youtube.com / googlevideo.com', tag: '4K STREAM' },
  { domain: 'instagram.com / x.com / discord.com', tag: 'SOCIAL' },
  { domain: 'github.com / cloudflare / global', tag: 'GLOBAL' },
];

export function EngineShowcase({ activeServers, avgPing }: EngineShowcaseProps) {
  const { t } = useI18n();

  return (
    <section id="engine" className="relative py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <div className="font-mono-tech mb-3 inline-flex items-center gap-2 rounded-full border border-[#00E5FF]/25 bg-[#00E5FF]/10 px-3.5 py-1 text-[11px] font-semibold tracking-[0.18em] text-[#00E5FF]">
            <Terminal className="h-3.5 w-3.5" />
            {t.engine.eyebrow}
          </div>
          <h2 className="font-display text-metallic text-3xl font-bold tracking-tight sm:text-4xl">
            {t.engine.title}
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-400 sm:text-base">
            {t.engine.subtitle}
          </p>
        </div>

        <div className="mt-14 space-y-12">
          {/* Frame 1: 3-Stage Verification Pipeline */}
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-5"
            >
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#00E5FF]/25 bg-[#00E5FF]/10 text-[#00E5FF]">
                <Shield className="h-5 w-5" />
              </div>
              <h3 className="font-display text-2xl font-bold text-white">
                {t.engine.frame1Heading}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">
                {t.engine.frame1Desc}
              </p>

              <div className="mt-6 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/8 bg-[#0C1118]/90 p-3.5">
                  <div className="font-mono-tech text-xs text-slate-500">ACTIVE POOL</div>
                  <div className="font-mono-tech mt-1 text-xl font-bold text-[#00E5FF]">
                    {activeServers > 0 ? `${activeServers} nodes` : '20–25 nodes'}
                  </div>
                </div>
                <div className="rounded-xl border border-white/8 bg-[#0C1118]/90 p-3.5">
                  <div className="font-mono-tech text-xs text-slate-500">MEDIAN TTFB</div>
                  <div className="font-mono-tech mt-1 text-xl font-bold text-[#10B981]">
                    {avgPing ? `${avgPing} ms` : '< 380 ms'}
                  </div>
                </div>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: 0.08 }}
              className="lg:col-span-7"
            >
              <div className="glass-card overflow-hidden rounded-2xl border border-white/10 shadow-2xl shadow-black/60">
                {/* macOS dark window bar */}
                <div className="flex items-center justify-between border-b border-white/8 bg-[#080C12] px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
                  </div>
                  <span className="font-mono-tech text-[11px] text-slate-400">
                    {t.engine.frame1Title}
                  </span>
                  <span className="font-mono-tech rounded bg-[#10B981]/15 px-2 py-0.5 text-[10px] font-semibold text-[#10B981]">
                    CRON 0 * * * *
                  </span>
                </div>

                {/* Pipeline visualization */}
                <div className="space-y-3 p-5 sm:p-6">
                  {t.engine.frame1Steps.map((step, idx) => (
                    <div
                      key={step.stage}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/6 bg-[#05070A]/80 px-4 py-3 transition hover:border-[#00E5FF]/25"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono-tech flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#00E5FF]/30 bg-[#00E5FF]/10 text-xs font-bold text-[#00E5FF]">
                          {step.stage}
                        </span>
                        <span className="text-xs font-medium text-slate-100 sm:text-sm">
                          {step.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tech rounded-md bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300">
                          {step.meta}
                        </span>
                        <CheckCircle2
                          className={`h-4 w-4 shrink-0 ${
                            idx === 3 ? 'text-[#00E5FF]' : 'text-[#10B981]'
                          }`}
                        />
                      </div>
                    </div>
                  ))}

                  <div className="font-mono-tech mt-3 rounded-xl border border-[#00E5FF]/15 bg-[#00E5FF]/[0.04] px-4 py-2.5 text-[11px] text-slate-300">
                    <span className="text-[#00E5FF]">finalmask.tcp</span> → fragment(packets=
                    <span className="text-[#10B981]">"tlshello"</span>, length=
                    <span className="text-[#10B981]">"10-20"</span>, delay=
                    <span className="text-[#10B981]">"0"</span>)
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          {/* Frame 2: Smart Split-Tunneling Visualizer */}
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45 }}
              className="order-2 lg:order-1 lg:col-span-7"
            >
              <div className="glass-card overflow-hidden rounded-2xl border border-white/10 shadow-2xl shadow-black/60">
                <div className="flex items-center justify-between border-b border-white/8 bg-[#080C12] px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
                  </div>
                  <span className="font-mono-tech text-[11px] text-slate-400">
                    {t.engine.frame2Title}
                  </span>
                  <span className="font-mono-tech rounded bg-[#00E5FF]/15 px-2 py-0.5 text-[10px] font-semibold text-[#00E5FF]">
                    SPLIT-TUNNEL
                  </span>
                </div>

                <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
                  {/* Direct RU Column */}
                  <div className="rounded-xl border border-[#10B981]/20 bg-[#10B981]/[0.04] p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="font-mono-tech text-[11px] font-bold tracking-wider text-[#10B981]">
                        → {t.engine.directLabel}
                      </span>
                      <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                    </div>
                    <div className="space-y-2">
                      {DIRECT_TARGETS.map((item) => (
                        <div
                          key={item.domain}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[#05070A]/75 px-2.5 py-2"
                        >
                          <span className="font-mono-tech truncate text-[11px] text-slate-300">
                            {item.domain}
                          </span>
                          <span className="font-mono-tech shrink-0 rounded bg-[#10B981]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#10B981]">
                            {item.tag}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Proxy Stealth Column */}
                  <div className="rounded-xl border border-[#00E5FF]/25 bg-[#00E5FF]/[0.05] p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="font-mono-tech text-[11px] font-bold tracking-wider text-[#00E5FF]">
                        → {t.engine.proxyLabel}
                      </span>
                      <span className="h-2 w-2 animate-pulse rounded-full bg-[#00E5FF]" />
                    </div>
                    <div className="space-y-2">
                      {PROXY_TARGETS.map((item) => (
                        <div
                          key={item.domain}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[#05070A]/75 px-2.5 py-2"
                        >
                          <span className="font-mono-tech truncate text-[11px] text-slate-200">
                            {item.domain}
                          </span>
                          <span className="font-mono-tech shrink-0 rounded bg-[#00E5FF]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#00E5FF]">
                            {item.tag}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: 0.08 }}
              className="order-1 lg:order-2 lg:col-span-5"
            >
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#10B981]/25 bg-[#10B981]/10 text-[#10B981]">
                <Split className="h-5 w-5" />
              </div>
              <h3 className="font-display text-2xl font-bold text-white">
                {t.engine.frame2Heading}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">
                {t.engine.frame2Desc}
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                {['geoip:ru', 'geosite:category-gov-ru', 'geosite:vk', 'geosite:yandex', 'xn--*'].map(
                  (rule) => (
                    <span
                      key={rule}
                      className="font-mono-tech inline-flex items-center gap-1.5 rounded-lg border border-white/8 bg-[#0C1118] px-3 py-1.5 text-[11px] text-slate-300"
                    >
                      <Globe2 className="h-3 w-3 text-[#10B981]" />
                      {rule}
                    </span>
                  )
                )}
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
