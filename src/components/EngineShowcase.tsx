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
    mode: 'proxy',
    rule: 'default → proxy (finalmask: tlshello 10-20B)',
    cc: 'FI',
    exit: 'Finland · VLESS REALITY',
    ping: '23 ms',
    status: '200 OK',
  },
  {
    domain: 'sberbank.ru',
    mode: 'direct',
    rule: 'geosite:category-ru + domain:sberbank.ru',
    cc: 'RU',
    exit: 'Local RU ISP (Direct)',
    ping: '8 ms',
    status: 'DIRECT',
  },
  {
    domain: 'youtube.com',
    mode: 'proxy',
    rule: 'default → proxy (xtls-rprx-vision)',
    cc: 'DE',
    exit: 'Germany · VLESS REALITY',
    ping: '33 ms',
    status: '200 OK',
  },
  {
    domain: 'ozon.ru',
    mode: 'direct',
    rule: 'domain:ozon.ru + geoip:ru',
    cc: 'RU',
    exit: 'Local RU ISP (Direct)',
    ping: '11 ms',
    status: 'DIRECT',
  },
  {
    domain: 'chatgpt.com',
    mode: 'proxy',
    rule: 'default → proxy (finalmask: tlshello 10-20B)',
    cc: 'NL',
    exit: 'Netherlands · VLESS REALITY',
    ping: '42 ms',
    status: '200 OK',
  },
  {
    domain: 'gosuslugi.ru',
    mode: 'direct',
    rule: 'geosite:category-gov-ru',
    cc: 'RU',
    exit: 'Local RU ISP (Direct)',
    ping: '9 ms',
    status: 'DIRECT',
  },
  {
    domain: 'tbank.ru',
    mode: 'direct',
    rule: 'domain:tbank.ru + geoip:ru',
    cc: 'RU',
    exit: 'Local RU ISP (Direct)',
    ping: '7 ms',
    status: 'DIRECT',
  },
  {
    domain: 'instagram.com',
    mode: 'proxy',
    rule: 'default → proxy (finalmask: tlshello 10-20B)',
    cc: 'CH',
    exit: 'Switzerland · VLESS REALITY',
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
      className="scroll-mt-24 border-t border-white/[0.08] py-24 sm:py-32"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <div className="font-mono-tech mb-4 flex items-center gap-3 text-[11px] font-medium tracking-[0.16em] text-[#7E8494] uppercase">
                <span className="text-[#2DD4BF]">02</span>
                <span className="h-px w-8 bg-white/15" />
                <span>{t.engine.eyebrow}</span>
              </div>
              <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-[#F3F4F6] sm:text-5xl sm:leading-[1.06]">
                {t.engine.title}
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-sm leading-relaxed text-[#A1A6B3] sm:text-base">
                {t.engine.subtitle}
              </p>
            </div>
          </div>
        </Reveal>

        <div className="mt-14 grid gap-6 lg:grid-cols-12">
          {/* LEFT (7 cols): Interactive Live Split-Tunnel Routing Simulator */}
          <Reveal className="lg:col-span-7">
            <div className="hairline-frame flex h-full flex-col justify-between rounded-2xl p-6 sm:p-7">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Split className="h-4 w-4 text-[#2DD4BF]" />
                    <h3 className="font-display text-lg font-semibold text-[#F3F4F6]">
                      {t.engine.frame2Heading}
                    </h3>
                  </div>
                  <span
                    dir="ltr"
                    className="font-mono-tech rounded border border-white/[0.09] bg-white/[0.03] px-2 py-0.5 text-[10px] font-medium tracking-wider text-[#9298A8] uppercase"
                  >
                    INTERACTIVE LAB
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#A1A6B3] sm:text-sm">
                  {t.engine.frame2Desc}
                </p>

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
                            ? 'border-white/25 bg-white/[0.1] text-white'
                            : 'border-white/[0.08] bg-[#13151B] text-[#A1A6B3] hover:border-white/18 hover:text-white'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.mode === 'proxy' ? 'bg-[#2DD4BF]' : 'bg-[#94A3B8]'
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
                  className="mt-5 overflow-hidden rounded-xl border border-white/[0.08] bg-[#13151B] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3.5">
                    <div className="flex items-center gap-2 font-mono-tech text-xs">
                      <span className="text-[#7E8494]">REQ</span>
                      <span className="font-semibold text-[#F3F4F6]">https://{selected.domain}</span>
                    </div>
                    <span
                      className={`font-mono-tech rounded px-2 py-0.5 text-[10px] font-semibold ${
                        isProxy
                          ? 'border border-teal-500/25 bg-teal-500/10 text-teal-300'
                          : 'border border-white/12 bg-white/[0.05] text-[#D1D5DF]'
                      }`}
                    >
                      {isProxy ? t.engine.proxyLabel : t.engine.directLabel}
                    </span>
                  </div>

                  {/* Animated Signal Flow Rail */}
                  <div className="my-5 flex items-center gap-3">
                    <span className="font-mono-tech shrink-0 rounded-md border border-white/10 bg-[#1C1F27] px-2.5 py-1 text-[10px] font-semibold text-[#E5E7EB]">
                      CLIENT
                    </span>
                    <div className="relative h-px flex-1 overflow-hidden bg-white/12">
                      <div
                        className={`animate-packet absolute inset-y-0 w-1/3 ${
                          isProxy
                            ? 'bg-gradient-to-r from-transparent via-[#2DD4BF] to-transparent'
                            : 'bg-gradient-to-r from-transparent via-white/75 to-transparent'
                        }`}
                      />
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#7E8494]" />
                    <span className="font-mono-tech inline-flex shrink-0 items-center gap-2 rounded-md border border-white/12 bg-[#1C1F27] px-2.5 py-1 text-[10px] font-semibold text-[#F3F4F6]">
                      <CountryFlag code={selected.cc} size="xs" />
                      <span>{selected.exit}</span>
                    </span>
                  </div>

                  <div className="grid gap-3 font-mono-tech text-[11px] sm:grid-cols-3">
                    <div className="rounded-lg border border-white/[0.07] bg-[#181A21] p-3">
                      <div className="text-[9px] text-[#7E8494]">MATCHED RULE</div>
                      <div className="mt-1 truncate text-[#E5E7EB]">{selected.rule}</div>
                    </div>
                    <div className="rounded-lg border border-white/[0.07] bg-[#181A21] p-3">
                      <div className="text-[9px] text-[#7E8494]">LATENCY</div>
                      <div className="mt-1 font-semibold text-[#2DD4BF]">{selected.ping}</div>
                    </div>
                    <div className="rounded-lg border border-white/[0.07] bg-[#181A21] p-3">
                      <div className="text-[9px] text-[#7E8494]">RESULT</div>
                      <div className="mt-1 font-semibold text-[#F3F4F6]">{selected.status}</div>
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
                    <Shield className="h-4 w-4 text-[#2DD4BF]" />
                    <h3 className="font-display text-lg font-semibold text-[#F3F4F6]">
                      {t.engine.frame1Heading}
                    </h3>
                  </div>
                  <span dir="ltr" className="font-mono-tech text-[10px] font-medium text-[#7E8494]">
                    CRON 1H
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#A1A6B3] sm:text-sm">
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
                            ? 'border-white/20 bg-white/[0.06]'
                            : 'border-white/[0.07] bg-[#13151B] hover:border-white/14 hover:bg-[#1C1F27]'
                        }`}
                      >
                        <span
                          dir="ltr"
                          className={`font-mono-tech mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-semibold ${
                            isActive
                              ? 'bg-[#EFF1F5] text-[#111216]'
                              : 'bg-white/[0.06] text-[#9298A8]'
                          }`}
                        >
                          {step.stage}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display text-xs font-semibold text-[#F3F4F6] sm:text-sm">
                              {step.label}
                            </span>
                            <CheckCircle2
                              className={`h-3.5 w-3.5 shrink-0 ${
                                isActive ? 'text-[#2DD4BF]' : 'text-[#5A6070]'
                              }`}
                            />
                          </div>
                          <p className="mt-1 font-mono-tech text-[11px] leading-relaxed text-[#9298A8]">
                            {step.meta}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                dir="ltr"
                className="mt-6 flex items-center justify-between border-t border-white/[0.08] pt-4 font-mono-tech text-[11px]"
              >
                <span className="inline-flex items-center gap-1.5 text-[#D1D5DF]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#2DD4BF]" />
                  <span>{activeServers > 0 ? `${activeServers} active` : '350+ nodes'}</span>
                </span>
                <span className="font-medium text-[#2DD4BF]">
                  {avgPing ? `avg ${avgPing} ms` : '~75 ms'}
                </span>
                <span className={`text-[#7E8494] ${dir === 'rtl' ? 'hidden sm:inline' : ''}`}>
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
