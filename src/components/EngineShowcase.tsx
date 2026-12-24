import { useState } from 'react';
import { ArrowRight, CheckCircle2, Shield, Split } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { CountryFlag } from './CountryFlag';
import { Reveal } from './Reveal';

interface EngineShowcaseProps {
  activeServers: number;
  avgPing: number | null;
}

interface RouteSample {
  domain: string;
  category: string;
  mode: 'proxy' | 'direct';
  rule: string;
  cc: string;
  exit: string;
  ping: string;
  status: string;
}

const ROUTE_SAMPLES: RouteSample[] = [
  {
    domain: 'gemini.google.com',
    category: 'AI',
    mode: 'proxy',
    rule: 'default → proxy (finalmask: tlshello 10-20B)',
    cc: 'FI',
    exit: 'Finland • VLESS REALITY',
    ping: '17 ms',
    status: '200 OK',
  },
  {
    domain: 'sberbank.ru',
    category: 'BANK',
    mode: 'direct',
    rule: 'geosite:category-ru + domain:sberbank.ru',
    cc: 'RU',
    exit: 'Local RU ISP (Direct)',
    ping: '8 ms',
    status: 'DIRECT',
  },
  {
    domain: 'youtube.com',
    category: '4K',
    mode: 'proxy',
    rule: 'default → proxy (xtls-rprx-vision)',
    cc: 'SE',
    exit: 'Sweden • VLESS REALITY',
    ping: '20 ms',
    status: '200 OK',
  },
  {
    domain: 'ozon.ru',
    category: 'SHOP',
    mode: 'direct',
    rule: 'domain:ozon.ru + geoip:ru',
    cc: 'RU',
    exit: 'Local RU ISP (Direct)',
    ping: '11 ms',
    status: 'DIRECT',
  },
  {
    domain: 'chatgpt.com',
    category: 'AI',
    mode: 'proxy',
    rule: 'default → proxy (finalmask: tlshello 10-20B)',
    cc: 'NL',
    exit: 'Netherlands • VLESS REALITY',
    ping: '42 ms',
    status: '200 OK',
  },
  {
    domain: 'gosuslugi.ru',
    category: 'GOV',
    mode: 'direct',
    rule: 'geosite:category-gov-ru',
    cc: 'RU',
    exit: 'Local RU ISP (Direct)',
    ping: '9 ms',
    status: 'DIRECT',
  },
  {
    domain: 'tbank.ru',
    category: 'BANK',
    mode: 'direct',
    rule: 'domain:tbank.ru + geoip:ru',
    cc: 'RU',
    exit: 'Local RU ISP (Direct)',
    ping: '7 ms',
    status: 'DIRECT',
  },
  {
    domain: 'instagram.com',
    category: 'SOCIAL',
    mode: 'proxy',
    rule: 'default → proxy (finalmask: tlshello 10-20B)',
    cc: 'DE',
    exit: 'Germany • VLESS REALITY',
    ping: '33 ms',
    status: '200 OK',
  },
];

export function EngineShowcase({ activeServers, avgPing }: EngineShowcaseProps) {
  const { t, dir } = useI18n();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [activeStage, setActiveStage] = useState(1);

  const selected = ROUTE_SAMPLES[selectedIdx];
  const isProxy = selected.mode === 'proxy';

  return (
    <section
      id="engine"
      className="scroll-mt-24 border-t border-slate-400/15 py-24 sm:py-32"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <div className="font-mono-tech mb-4 flex items-center gap-3 text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                <span className="text-[#38BDF8]">02</span>
                <span className="h-px w-8 bg-slate-400/25" />
                <span>{t.engine.eyebrow}</span>
              </div>
              <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-white sm:text-5xl sm:leading-[1.06]">
                {t.engine.title}
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
                {t.engine.subtitle}
              </p>
            </div>
          </div>
        </Reveal>

        {/* Interactive 2-Part Engineering Showcase */}
        <div className="mt-14 grid gap-6 lg:grid-cols-12">
          {/* LEFT (7 cols): Interactive Live Split-Tunnel Routing Simulator */}
          <Reveal className="lg:col-span-7">
            <div className="hairline-frame flex h-full flex-col justify-between rounded-2xl p-6 sm:p-7">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Split className="h-4 w-4 text-[#38BDF8]" />
                    <h3 className="font-display text-lg font-bold text-white">
                      {t.engine.frame2Heading}
                    </h3>
                  </div>
                  <span
                    dir="ltr"
                    className="font-mono-tech rounded-md border border-sky-400/25 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-sky-300 uppercase"
                  >
                    INTERACTIVE LAB
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
                  {t.engine.frame2Desc}
                </p>

                {/* Clickable Domain Selector */}
                <div dir="ltr" className="mt-6 flex flex-wrap gap-2">
                  {ROUTE_SAMPLES.map((item, idx) => {
                    const active = idx === selectedIdx;
                    return (
                      <button
                        key={item.domain}
                        type="button"
                        onClick={() => setSelectedIdx(idx)}
                        className={`font-mono-tech inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-medium transition ${
                          active
                            ? item.mode === 'proxy'
                              ? 'border-sky-400/55 bg-sky-500/18 text-white'
                              : 'border-emerald-400/55 bg-emerald-500/18 text-white'
                            : 'border-slate-400/15 bg-slate-800/45 text-slate-300 hover:border-slate-300/35 hover:text-white'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.mode === 'proxy' ? 'bg-[#38BDF8]' : 'bg-[#34D399]'
                          }`}
                        />
                        <span>{item.domain}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Live Packet Route Trace Box */}
                <div
                  dir="ltr"
                  className="mt-5 overflow-hidden rounded-xl border border-slate-400/18 bg-[#0C1425] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-400/15 pb-3.5">
                    <div className="flex items-center gap-2 font-mono-tech text-xs">
                      <span className="text-slate-400">REQ</span>
                      <span className="font-semibold text-white">https://{selected.domain}</span>
                    </div>
                    <span
                      className={`font-mono-tech rounded-md px-2.5 py-0.5 text-[10px] font-bold ${
                        isProxy
                          ? 'bg-sky-500/18 text-[#38BDF8]'
                          : 'bg-emerald-500/18 text-[#34D399]'
                      }`}
                    >
                      {isProxy ? t.engine.proxyLabel : t.engine.directLabel}
                    </span>
                  </div>

                  {/* Animated Signal Flow Rail */}
                  <div className="my-5 flex items-center gap-3">
                    <span className="font-mono-tech shrink-0 rounded-md border border-slate-400/20 bg-slate-800/70 px-2.5 py-1 text-[10px] font-semibold text-slate-100">
                      CLIENT
                    </span>
                    <div className="relative h-[2px] flex-1 overflow-hidden bg-slate-700/70">
                      <div
                        className={`animate-packet absolute inset-y-0 w-1/3 ${
                          isProxy
                            ? 'bg-gradient-to-r from-transparent via-[#38BDF8] to-transparent'
                            : 'bg-gradient-to-r from-transparent via-[#34D399] to-transparent'
                        }`}
                      />
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span
                      className={`font-mono-tech inline-flex shrink-0 items-center gap-2 rounded-md border px-2.5 py-1 text-[10px] font-semibold ${
                        isProxy
                          ? 'border-sky-400/40 bg-sky-500/14 text-sky-200'
                          : 'border-emerald-400/40 bg-emerald-500/14 text-emerald-200'
                      }`}
                    >
                      <CountryFlag code={selected.cc} size="xs" />
                      <span>{selected.exit}</span>
                    </span>
                  </div>

                  <div className="grid gap-3 font-mono-tech text-[11px] sm:grid-cols-3">
                    <div className="rounded-lg border border-slate-400/15 bg-[#121D35] p-3">
                      <div className="text-[9px] text-slate-400">MATCHED RULE</div>
                      <div className="mt-1 truncate text-slate-100">{selected.rule}</div>
                    </div>
                    <div className="rounded-lg border border-slate-400/15 bg-[#121D35] p-3">
                      <div className="text-[9px] text-slate-400">LATENCY</div>
                      <div className="mt-1 font-bold text-[#34D399]">{selected.ping}</div>
                    </div>
                    <div className="rounded-lg border border-slate-400/15 bg-[#121D35] p-3">
                      <div className="text-[9px] text-slate-400">RESULT</div>
                      <div className="mt-1 font-bold text-white">{selected.status}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Reveal>

          {/* RIGHT (5 cols): 4-Stage Automated Pipeline */}
          <Reveal delayMs={90} className="lg:col-span-5">
            <div className="hairline-frame flex h-full flex-col justify-between rounded-2xl p-6 sm:p-7">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Shield className="h-4 w-4 text-[#34D399]" />
                    <h3 className="font-display text-lg font-bold text-white">
                      {t.engine.frame1Heading}
                    </h3>
                  </div>
                  <span
                    dir="ltr"
                    className="font-mono-tech text-[10px] font-medium text-slate-400"
                  >
                    CRON 1H
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
                  {t.engine.frame1Desc}
                </p>

                <div className="mt-6 space-y-2.5">
                  {t.engine.frame1Steps.map((step, idx) => {
                    const isActive = idx === activeStage;
                    return (
                      <button
                        key={step.stage}
                        type="button"
                        onClick={() => setActiveStage(idx)}
                        className={`flex w-full cursor-pointer items-start gap-3.5 rounded-xl border p-3.5 text-start transition ${
                          isActive
                            ? 'border-sky-400/40 bg-sky-500/12'
                            : 'border-slate-400/15 bg-[#0D1527]/70 hover:border-slate-300/30 hover:bg-[#131F38]'
                        }`}
                      >
                        <span
                          dir="ltr"
                          className={`font-mono-tech mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold ${
                            isActive
                              ? 'bg-[#38BDF8] text-[#06131F]'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {step.stage}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display text-xs font-semibold text-white sm:text-sm">
                              {step.label}
                            </span>
                            <CheckCircle2
                              className={`h-3.5 w-3.5 shrink-0 ${
                                isActive ? 'text-[#34D399]' : 'text-slate-500'
                              }`}
                            />
                          </div>
                          <p className="mt-1 font-mono-tech text-[11px] leading-relaxed text-slate-300">
                            {step.meta}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Edge Sync Telemetry Footer */}
              <div
                dir="ltr"
                className="mt-6 flex items-center justify-between border-t border-slate-400/15 pt-4 font-mono-tech text-[11px]"
              >
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                  <span>{activeServers > 0 ? `${activeServers} active` : '100+ nodes'}</span>
                </span>
                <span className="font-semibold text-[#38BDF8]">
                  {avgPing ? `avg ${avgPing} ms` : '~60 ms'}
                </span>
                <span className={`text-slate-400 ${dir === 'rtl' ? 'hidden sm:inline' : ''}`}>
                  D1 Edge Sync
                </span>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
