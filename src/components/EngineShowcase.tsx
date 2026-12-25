import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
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
    rule: 'default → proxy (:443 · tlshello 10-20B)',
    cc: 'FI',
    exit: 'Finland · VLESS REALITY',
    ping: '73 ms',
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
    ping: '100 ms',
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
    rule: 'default → proxy (:443 · tlshello 10-20B)',
    cc: 'NL',
    exit: 'Netherlands · VLESS REALITY',
    ping: '30 ms',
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
    rule: 'default → proxy (:443 · tlshello 10-20B)',
    cc: 'SE',
    exit: 'Sweden · VLESS REALITY',
    ping: '140 ms',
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
      className="relative scroll-mt-24 py-24 sm:py-32"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-px max-w-5xl bg-gradient-to-r from-transparent via-white/[0.12] to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_48%_100%_at_50%_0%,rgba(16,185,129,0.05),transparent_76%)]"
      />
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <div className="mb-3 text-xs font-medium tracking-wide text-zinc-400">
                {t.engine.eyebrow}
              </div>
              <h2 className="font-display text-3xl font-bold tracking-[-0.035em] text-white sm:text-5xl sm:leading-[1.08]">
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

        <div className="mt-14 grid gap-6 lg:grid-cols-12">
          {/* LEFT (7 cols): Interactive Split-Tunnel Routing Inspector */}
          <Reveal className="lg:col-span-7">
            <div className="hairline-frame flex h-full flex-col justify-between rounded-2xl p-6 sm:p-8">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display text-lg font-semibold text-white">
                    {t.engine.frame2Heading}
                  </h3>
                  <span
                    dir="ltr"
                    className="font-mono-tech rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-0.5 text-[10px] text-zinc-400"
                  >
                    Xray Routing
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                  {t.engine.frame2Desc}
                </p>

                <div dir="ltr" className="mt-6 flex flex-wrap gap-1.5">
                  {ROUTE_SAMPLES.map((item, idx) => {
                    const active = idx === selectedIdx;
                    return (
                      <button
                        key={item.domain}
                        type="button"
                        onClick={() => setSelectedIdx(idx)}
                        className={`font-mono-tech inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                          active
                            ? 'border-white/25 bg-white/[0.1] text-white shadow-xs'
                            : 'border-white/[0.06] bg-[#090B11] text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.mode === 'proxy' ? 'bg-[#38BDF8]' : 'bg-zinc-500'
                          }`}
                        />
                        <span>{item.domain}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Live Packet Route Trace Terminal */}
                <div
                  dir="ltr"
                  className="mt-6 overflow-hidden rounded-xl border border-white/[0.075] bg-[#07090E] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.065] pb-3.5">
                    <div className="flex items-center gap-2 font-mono-tech text-xs">
                      <span className="text-zinc-500">GET</span>
                      <span className="font-medium text-zinc-100">https://{selected.domain}</span>
                    </div>
                    <span
                      className={`font-mono-tech rounded-md px-2.5 py-0.5 text-[10px] font-medium ${
                        isProxy
                          ? 'border border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#7DD3FC]'
                          : 'border border-white/12 bg-white/[0.05] text-zinc-300'
                      }`}
                    >
                      {isProxy ? t.engine.proxyLabel : t.engine.directLabel}
                    </span>
                  </div>

                  {/* Signal Flow Rail */}
                  <div className="my-5 flex items-center gap-3">
                    <span className="font-mono-tech shrink-0 rounded-md border border-white/[0.09] bg-[#10141E] px-2.5 py-1 text-[10px] font-medium text-zinc-300">
                      CLIENT
                    </span>
                    <div className="relative h-px flex-1 overflow-hidden bg-white/[0.1]">
                      <div
                        className={`animate-packet absolute inset-y-0 w-1/3 ${
                          isProxy
                            ? 'bg-gradient-to-r from-transparent via-[#38BDF8] to-transparent'
                            : 'bg-gradient-to-r from-transparent via-white/70 to-transparent'
                        }`}
                      />
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                    <span className="font-mono-tech inline-flex shrink-0 items-center gap-2 rounded-md border border-white/[0.1] bg-[#10141E] px-2.5 py-1 text-[10px] font-medium text-zinc-100">
                      <CountryFlag code={selected.cc} size="xs" />
                      <span>{selected.exit}</span>
                    </span>
                  </div>

                  <div className="grid gap-2.5 font-mono-tech text-[11px] sm:grid-cols-3">
                    <div className="rounded-lg border border-white/[0.06] bg-[#0C0F17] p-3">
                      <div className="text-[9.5px] text-zinc-500">RULE</div>
                      <div className="mt-1 truncate text-zinc-200">{selected.rule}</div>
                    </div>
                    <div className="rounded-lg border border-white/[0.06] bg-[#0C0F17] p-3">
                      <div className="text-[9.5px] text-zinc-500">RTT</div>
                      <div className="mt-1 font-medium text-white">{selected.ping}</div>
                    </div>
                    <div className="rounded-lg border border-white/[0.06] bg-[#0C0F17] p-3">
                      <div className="text-[9.5px] text-zinc-500">STATUS</div>
                      <div className="mt-1 font-medium text-[#34D399]">{selected.status}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Reveal>

          {/* RIGHT (5 cols): Connected Vertical 4-Stage Verification Spine */}
          <Reveal delayMs={90} className="lg:col-span-5">
            <div className="hairline-frame flex h-full flex-col justify-between rounded-2xl p-6 sm:p-8">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display text-lg font-semibold text-white">
                    {t.engine.frame1Heading}
                  </h3>
                  <span
                    dir="ltr"
                    className="font-mono-tech shrink-0 whitespace-nowrap rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-0.5 text-[10px] text-zinc-400"
                  >
                    10 Shards · 1h
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                  {t.engine.frame1Desc}
                </p>

                {/* Connected Architectural Spine */}
                <div className="relative mt-7 space-y-2.5">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-5 bottom-5 start-[23px] w-px bg-white/[0.09]"
                  />
                  {t.engine.frame1Steps.map((step, idx) => {
                    const isActive = idx === activeStage;
                    return (
                      <button
                        key={step.stage}
                        type="button"
                        onClick={() => setActiveStage(idx)}
                        className={`relative flex w-full cursor-pointer items-start gap-3.5 rounded-xl border p-3.5 text-start transition ${
                          isActive
                            ? 'border-white/20 bg-white/[0.06] shadow-xs'
                            : 'border-transparent bg-transparent hover:border-white/[0.07] hover:bg-white/[0.025]'
                        }`}
                      >
                        <span
                          dir="ltr"
                          className={`font-mono-tech relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold transition ${
                            isActive
                              ? 'border-white bg-white text-[#090B10]'
                              : 'border-white/15 bg-[#0C0F17] text-zinc-400'
                          }`}
                        >
                          {step.stage}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="font-display text-xs font-semibold text-zinc-100 sm:text-sm">
                            {step.label}
                          </div>
                          <p className="mt-1 font-mono-tech text-[11px] leading-relaxed text-zinc-400">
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
                className="mt-6 flex items-center justify-between border-t border-white/[0.07] pt-4 font-mono-tech text-[11px] text-zinc-400"
              >
                <span className="inline-flex items-center gap-2 text-zinc-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                  <span>{activeServers > 0 ? `${activeServers} gold nodes` : 'Live fleet'}</span>
                </span>
                <span>{avgPing ? `${avgPing} ms` : '~110 ms'}</span>
                <span className={dir === 'rtl' ? 'hidden sm:inline' : ''}>Edge D1</span>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
