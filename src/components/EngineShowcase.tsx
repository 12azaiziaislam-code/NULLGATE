import { useState } from 'react';
import { ArrowRight, CheckCircle2, Shield, Split } from 'lucide-react';
import { useI18n } from '../lib/i18n';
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
    exit: '🇸🇪 Stockholm • VLESS REALITY',
    ping: '138 ms',
    status: '200 OK',
  },
  {
    domain: 'sberbank.ru',
    category: 'BANK',
    mode: 'direct',
    rule: 'geosite:category-ru + domain:sberbank.ru',
    exit: 'Local RU ISP (Direct)',
    ping: '8 ms',
    status: 'DIRECT',
  },
  {
    domain: 'youtube.com',
    category: '4K',
    mode: 'proxy',
    rule: 'default → proxy (xtls-rprx-vision)',
    exit: '🇪🇪 Tallinn • VLESS REALITY',
    ping: '116 ms',
    status: '200 OK',
  },
  {
    domain: 'ozon.ru',
    category: 'SHOP',
    mode: 'direct',
    rule: 'domain:ozon.ru + geoip:ru',
    exit: 'Local RU ISP (Direct)',
    ping: '11 ms',
    status: 'DIRECT',
  },
  {
    domain: 'chatgpt.com',
    category: 'AI',
    mode: 'proxy',
    rule: 'default → proxy (finalmask: tlshello 10-20B)',
    exit: '🇳🇱 Amsterdam • VLESS REALITY',
    ping: '162 ms',
    status: '200 OK',
  },
  {
    domain: 'gosuslugi.ru',
    category: 'GOV',
    mode: 'direct',
    rule: 'geosite:category-gov-ru',
    exit: 'Local RU ISP (Direct)',
    ping: '9 ms',
    status: 'DIRECT',
  },
  {
    domain: 'tbank.ru',
    category: 'BANK',
    mode: 'direct',
    rule: 'domain:tbank.ru + geoip:ru',
    exit: 'Local RU ISP (Direct)',
    ping: '7 ms',
    status: 'DIRECT',
  },
  {
    domain: 'instagram.com',
    category: 'SOCIAL',
    mode: 'proxy',
    rule: 'default → proxy (finalmask: tlshello 10-20B)',
    exit: '🇩🇪 Frankfurt • VLESS REALITY',
    ping: '149 ms',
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
      className="scroll-mt-24 border-t border-white/[0.07] py-24 sm:py-32"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Swiss Editorial Header — Left/Start Aligned, NO AI Pill Badge! */}
        <Reveal>
          <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <div className="font-mono-tech mb-4 flex items-center gap-3 text-[11px] font-medium tracking-[0.16em] text-zinc-500 uppercase">
                <span className="text-[#06D6F2]">02</span>
                <span className="h-px w-8 bg-white/15" />
                <span>{t.engine.eyebrow}</span>
              </div>
              <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-white sm:text-5xl sm:leading-[1.06]">
                {t.engine.title}
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-sm leading-relaxed text-zinc-400 sm:text-base">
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
                    <Split className="h-4 w-4 text-[#06D6F2]" />
                    <h3 className="font-display text-lg font-bold text-white">
                      {t.engine.frame2Heading}
                    </h3>
                  </div>
                  <span
                    dir="ltr"
                    className="font-mono-tech text-[10px] tracking-wider text-zinc-500 uppercase"
                  >
                    INTERACTIVE LAB
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-400 sm:text-sm">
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
                        className={`font-mono-tech inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] transition ${
                          active
                            ? item.mode === 'proxy'
                              ? 'border-[#06D6F2]/50 bg-[#06D6F2]/12 text-white'
                              : 'border-[#10B981]/50 bg-[#10B981]/12 text-white'
                            : 'border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.mode === 'proxy' ? 'bg-[#06D6F2]' : 'bg-[#10B981]'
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
                  className="mt-5 overflow-hidden rounded-xl border border-white/[0.08] bg-[#050608] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3.5">
                    <div className="flex items-center gap-2 font-mono-tech text-xs">
                      <span className="text-zinc-500">REQ</span>
                      <span className="font-semibold text-white">https://{selected.domain}</span>
                    </div>
                    <span
                      className={`font-mono-tech rounded px-2 py-0.5 text-[10px] font-bold ${
                        isProxy
                          ? 'bg-[#06D6F2]/15 text-[#06D6F2]'
                          : 'bg-[#10B981]/15 text-[#10B981]'
                      }`}
                    >
                      {isProxy ? t.engine.proxyLabel : t.engine.directLabel}
                    </span>
                  </div>

                  {/* Animated Signal Flow Rail */}
                  <div className="my-5 flex items-center gap-3">
                    <span className="font-mono-tech shrink-0 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] text-zinc-300">
                      CLIENT
                    </span>
                    <div className="relative h-px flex-1 overflow-hidden bg-white/10">
                      <div
                        className={`animate-packet absolute inset-y-0 w-1/3 ${
                          isProxy
                            ? 'bg-gradient-to-r from-transparent via-[#06D6F2] to-transparent'
                            : 'bg-gradient-to-r from-transparent via-[#10B981] to-transparent'
                        }`}
                      />
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
                    <span
                      className={`font-mono-tech shrink-0 rounded-md border px-2.5 py-1 text-[10px] font-semibold ${
                        isProxy
                          ? 'border-[#06D6F2]/35 bg-[#06D6F2]/10 text-[#06D6F2]'
                          : 'border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]'
                      }`}
                    >
                      {selected.exit}
                    </span>
                  </div>

                  <div className="grid gap-3 font-mono-tech text-[11px] sm:grid-cols-3">
                    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
                      <div className="text-[9px] text-zinc-500">MATCHED RULE</div>
                      <div className="mt-0.5 truncate text-zinc-200">{selected.rule}</div>
                    </div>
                    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
                      <div className="text-[9px] text-zinc-500">LATENCY</div>
                      <div className="mt-0.5 font-bold text-[#10B981]">{selected.ping}</div>
                    </div>
                    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
                      <div className="text-[9px] text-zinc-500">RESULT</div>
                      <div className="mt-0.5 font-bold text-white">{selected.status}</div>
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
                    <Shield className="h-4 w-4 text-[#10B981]" />
                    <h3 className="font-display text-lg font-bold text-white">
                      {t.engine.frame1Heading}
                    </h3>
                  </div>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                  {t.engine.frame1Desc}
                </p>

                <div className="mt-6 divide-y divide-white/[0.07] border-y border-white/[0.07]">
                  {t.engine.frame1Steps.map((step, idx) => {
                    const selectedStep = activeStage === idx;
                    return (
                      <button
                        key={step.stage}
                        type="button"
                        onClick={() => setActiveStage(idx)}
                        className={`flex w-full cursor-pointer items-center justify-between gap-3 py-3.5 text-start transition ${
                          selectedStep ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`font-mono-tech text-xs font-bold ${
                              selectedStep ? 'text-[#06D6F2]' : 'text-zinc-600'
                            }`}
                          >
                            {step.stage}
                          </span>
                          <div>
                            <div className="text-xs font-semibold sm:text-sm">{step.label}</div>
                            <div dir="ltr" className="font-mono-tech mt-0.5 text-[10px] text-zinc-500">
                              {step.meta}
                            </div>
                          </div>
                        </div>
                        <CheckCircle2
                          className={`h-4 w-4 shrink-0 transition ${
                            selectedStep ? 'text-[#10B981]' : 'text-zinc-700'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                dir="ltr"
                className="mt-5 grid grid-cols-2 divide-x divide-white/[0.07] rounded-xl border border-white/[0.07] bg-[#050608] font-mono-tech text-xs"
              >
                <div className="p-3.5">
                  <div className="text-[9px] text-zinc-500">ACTIVE POOL</div>
                  <div className="mt-1 font-bold text-white">
                    {activeServers > 0 ? `${activeServers} nodes` : '20–25 nodes'}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-[9px] text-zinc-500">MEDIAN TTFB</div>
                  <div className="mt-1 font-bold text-[#10B981]">
                    {avgPing ? `${avgPing} ms` : '< 380 ms'}
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
        </div>

        {/* Hidden direction helper safeguard */}
        <span className="sr-only">{dir}</span>
      </div>
    </section>
  );
}
