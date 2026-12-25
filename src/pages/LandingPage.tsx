import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Download,
  KeyRound,
  Lock,
  Menu,
  Plus,
  User,
  X,
} from 'lucide-react';
import { ActivationForm, ActivationModal } from '../components/ActivationForm';
import { BrandLogo } from '../components/BrandLogo';
import { CountryFlag } from '../components/CountryFlag';
import { EngineShowcase } from '../components/EngineShowcase';
import {
  GgselCheckoutModal,
  type SelectedCheckoutPlan,
} from '../components/GgselCheckoutModal';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import {
  AndroidGlyph,
  AppleGlyph,
  MacDesktopGlyph,
  WindowsGlyph,
} from '../components/PlatformIcons';
import { Reveal } from '../components/Reveal';
import { SiteBackdrop } from '../components/SiteBackdrop';
import { SpotlightCard } from '../components/SpotlightCard';
import { StealthTunnelCanvas } from '../components/StealthTunnelCanvas';
import { fetchProfile, fetchPublicStats, type PublicStatsResponse } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { usePwaInstall } from '../lib/pwa';

const VERIFIED_PLATFORMS = [
  { name: 'Google Gemini', meta: '200 OK' },
  { name: 'ChatGPT', meta: 'Low RTT' },
  { name: 'YouTube', meta: '4K 60fps' },
  { name: 'Instagram', meta: 'Unthrottled' },
  { name: 'Discord', meta: 'Voice & Stream' },
  { name: 'Telegram', meta: 'Media Fast' },
];

// All 4 download links live-verified HTTP 200 OK
const HAPP_APPS = [
  {
    name: 'Android',
    subtitle: 'Official GitHub APK',
    href: 'https://github.com/Happ-proxy/happ-android/releases/latest',
    glyph: AndroidGlyph,
    badge: 'v4.x · Direct APK',
  },
  {
    name: 'iOS / iPadOS',
    subtitle: 'Apple App Store',
    href: 'https://apps.apple.com/app/happ-proxy-utility/id6504287215',
    glyph: AppleGlyph,
    badge: 'iOS 15+ · Native',
  },
  {
    name: 'Windows',
    subtitle: 'Desktop x64 / ARM64',
    href: 'https://github.com/Happ-proxy/happ-desktop/releases/latest',
    glyph: WindowsGlyph,
    badge: 'Win 10/11 · TUN',
  },
  {
    name: 'macOS',
    subtitle: 'Apple Silicon & Intel',
    href: 'https://github.com/Happ-proxy/happ-desktop/releases/latest',
    glyph: MacDesktopGlyph,
    badge: 'macOS 12+ · DMG',
  },
];

export function LandingPage() {
  const { dir, t } = useI18n();
  const { canInstall, promptInstall } = usePwaInstall();

  const [stats, setStats] = useState<PublicStatsResponse | null>(null);
  const [hasProfileSession, setHasProfileSession] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activateModalOpen, setActivateModalOpen] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState<SelectedCheckoutPlan | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    fetchPublicStats()
      .then(setStats)
      .catch(() => {});

    fetchProfile()
      .then((res) => {
        if (res.ok) setHasProfileSession(true);
      })
      .catch(() => {});
  }, []);

  const activeServers = stats?.active_servers ?? 0;
  const avgPing = stats?.avg_ping_ms ?? null;
  const ggsel1m = stats?.ggsel_url_1m || 'https://ggsel.net/';
  const ggsel3m = stats?.ggsel_url_3m || 'https://ggsel.net/';

  const openCheckout = (id: '1m' | '3m') => {
    if (id === '1m') {
      setCheckoutPlan({
        id: '1m',
        name: t.pricing.plan1m.name,
        price: t.pricing.plan1m.price,
        period: t.pricing.plan1m.period,
        url: ggsel1m,
      });
    } else {
      setCheckoutPlan({
        id: '3m',
        name: t.pricing.plan3m.name,
        price: t.pricing.plan3m.price,
        period: t.pricing.plan3m.period,
        url: ggsel3m,
      });
    }
  };

  const navLinks = [
    { href: '#capabilities', label: t.nav.capabilities },
    { href: '#engine', label: t.nav.engine },
    { href: '#pricing', label: t.nav.pricing },
    { href: '#apps', label: t.nav.apps },
    { href: '#faq', label: t.nav.faq },
  ];

  const arrowFlip = dir === 'rtl' ? 'rotate-180' : '';

  return (
    <div className="relative min-h-screen bg-[#06080E] text-zinc-100">
      {/* Architectural Fiber-Optic Matrix & Photonic Circuit Backdrop */}
      <SiteBackdrop />

      {/* 1. Translucent Obsidian Glass Header */}
      <header className="studio-header sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="#" className="shrink-0">
            <BrandLogo size="sm" />
          </a>

          <nav className="hidden items-center gap-8 lg:flex">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-[13px] font-medium text-zinc-400 transition hover:text-white"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <LanguageSwitcher compact />

            {hasProfileSession && (
              <Link
                to="/profile"
                className="hidden items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.035] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/20 hover:bg-white/[0.07] sm:inline-flex"
              >
                <User className="h-3.5 w-3.5 text-zinc-300" />
                <span>{t.nav.profile}</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setActivateModalOpen(true)}
              className="btn-primary hidden cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold sm:inline-flex"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{t.nav.activate}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Menu"
              className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] p-2 text-zinc-300 transition hover:text-white lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Flush Mobile Menu */}
        {mobileMenuOpen && (
          <div className="border-t border-white/[0.07] bg-[#080A0F]/98 px-4 py-4 backdrop-blur-xl lg:hidden">
            <div className="flex flex-col space-y-1">
              {navLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-300 transition hover:bg-white/[0.04] hover:text-white"
                >
                  {item.label}
                </a>
              ))}
            </div>
            <div className="mt-3 grid gap-2 border-t border-white/[0.07] pt-3">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setActivateModalOpen(true);
                }}
                className="btn-primary flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold"
              >
                <KeyRound className="h-4 w-4" />
                <span>{t.nav.activate}</span>
              </button>
              {hasProfileSession && (
                <Link
                  to="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="btn-secondary flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold"
                >
                  <User className="h-4 w-4 text-zinc-300" />
                  <span>{t.nav.profile}</span>
                </Link>
              )}
              {canInstall && (
                <button
                  type="button"
                  onClick={() => {
                    promptInstall();
                    setMobileMenuOpen(false);
                  }}
                  className="btn-secondary flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-medium"
                >
                  <Download className="h-4 w-4 text-zinc-300" />
                  <span>{t.nav.installApp}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* 2. Flagship Hero — Editorial Precision + Live Stealth Packet Inspector */}
      <section className="relative z-10 overflow-hidden pt-14 pb-20 sm:pt-22 sm:pb-28">
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-12">
            {/* Editorial Copy Column */}
            <div className="lg:col-span-6">
              {/* Refined Jewel-Like Live Status Capsule */}
              <div className="mb-7 inline-flex max-w-full items-center gap-2.5 rounded-full border border-white/[0.11] bg-white/[0.035] py-1 ps-3 pe-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-65" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
                </span>
                <span className="truncate text-[11.5px] font-medium text-zinc-200">
                  {activeServers > 0
                    ? t.hero.badgeActive(activeServers)
                    : t.hero.badgeFallback}
                </span>
              </div>

              {/* Commanding Brushed-Platinum Display Headline */}
              <h1 className="font-display text-4xl font-bold tracking-[-0.04em] text-white sm:text-5xl lg:text-[3.65rem] lg:leading-[1.05]">
                {t.hero.headlineLine1}
                <span className="text-brand-gradient mt-1.5 block">
                  {t.hero.headlineLine2}
                </span>
              </h1>

              <p className="mt-6 max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-[15.5px] sm:leading-7">
                {t.hero.subheadline}
              </p>

              {/* Tactile Primary & Smoked-Glass Secondary Actions */}
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <a
                  href="#pricing"
                  className="btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold"
                >
                  <span>{t.hero.ctaPrimary}</span>
                  <ArrowRight className={`h-4 w-4 ${arrowFlip}`} />
                </a>

                <button
                  type="button"
                  onClick={() => setActivateModalOpen(true)}
                  className="btn-secondary inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-medium"
                >
                  <KeyRound className="h-4 w-4 text-zinc-400" />
                  <span>{t.hero.ctaSecondary}</span>
                </button>
              </div>

              {/* Open Architectural Editorial Spec Strip (No boxy green/cyan wrap!) */}
              <div className="mt-11 grid grid-cols-3 gap-4 border-t border-white/[0.08] pt-6 sm:gap-8">
                <div>
                  <div
                    dir="ltr"
                    className="font-display whitespace-nowrap text-xl font-semibold tracking-tight text-white sm:text-2xl"
                  >
                    {activeServers > 0 ? activeServers : '15+'}
                  </div>
                  <div className="mt-1 text-xs text-zinc-500">
                    {t.hero.metricNodes}
                  </div>
                </div>
                <div className="border-s border-white/[0.07] ps-4 sm:ps-6">
                  <div
                    dir="ltr"
                    className="font-display inline-flex items-center gap-2 whitespace-nowrap text-xl font-semibold tracking-tight text-white sm:text-2xl"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                    <span>{avgPing ? `${avgPing} ms` : '~110 ms'}</span>
                  </div>
                  <div className="mt-1 text-xs text-zinc-500">
                    {t.hero.metricPing}
                  </div>
                </div>
                <div className="border-s border-white/[0.07] ps-3 sm:ps-6">
                  <div className="font-display whitespace-nowrap text-lg font-semibold tracking-tight text-white sm:text-xl lg:text-2xl">
                    {t.hero.metricRotationVal}
                  </div>
                  <div className="mt-1 text-xs text-zinc-500">
                    {t.hero.metricRotation}
                  </div>
                </div>
              </div>
            </div>

            {/* Machined-Glass Stealth Packet Inspector Centerpiece */}
            <div className="lg:col-span-6">
              <StealthTunnelCanvas
                countries={stats?.countries}
                activeServers={activeServers}
                avgPing={avgPing}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Architectural Compatibility & Live Egress Network Rail */}
      <div className="relative z-10 border-y border-white/[0.065] bg-[#0B0E14]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-4 sm:flex-row sm:px-6 lg:px-8">
          <span className="shrink-0 text-[11px] font-medium tracking-wide text-zinc-500">
            {t.platformsStrip.label}
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {VERIFIED_PLATFORMS.map((platform) => (
              <span
                key={platform.name}
                className="inline-flex items-center gap-2 rounded-full border border-white/[0.065] bg-white/[0.025] px-3 py-1 text-xs font-medium text-zinc-200"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                <span>{platform.name}</span>
                <span dir="ltr" className="font-mono-tech text-[10px] text-zinc-500">
                  {platform.meta}
                </span>
              </span>
            ))}
          </div>
        </div>

        {stats && stats.countries.length > 0 && (
          <div className="border-t border-white/[0.05] bg-[#090B10]/85">
            <div className="edge-fade-x no-scrollbar mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-4 py-2.5 pe-8 sm:px-6 lg:px-8">
              {stats.countries.map((c) => (
                <span
                  key={c.country_code}
                  dir="ltr"
                  className="font-mono-tech inline-flex shrink-0 items-center gap-1.5 rounded-md border border-white/[0.07] bg-white/[0.025] px-2.5 py-1 text-[11px] text-zinc-300"
                >
                  <CountryFlag code={c.country_code} name={c.country_name} size="xs" />
                  <span>{c.country_name}</span>
                  <span className="text-zinc-500">
                    {c.min_ping_ms >= 10 ? `${c.min_ping_ms}ms` : `${c.count}×`}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. CAPABILITIES — Bespoke Architectural Bento (5 Distinct Visual Schematics) */}
      <section id="capabilities" className="relative z-10 scroll-mt-24 py-24 sm:py-32">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="max-w-2xl">
              <div className="mb-3 text-xs font-medium tracking-wide text-zinc-400">
                {t.capabilities.eyebrow}
              </div>
              <h2 className="font-display text-3xl font-bold tracking-[-0.035em] text-white sm:text-5xl sm:leading-[1.08]">
                {t.capabilities.title}
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-zinc-400 sm:text-base">
                {t.capabilities.subtitle}
              </p>
            </div>
          </Reveal>

          {/* Unified 1px Hairline Bento Grid — Every cell has a unique custom graphic */}
          <Reveal delayMs={70}>
            <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.075] shadow-[0_32px_80px_-36px_rgba(0,0,0,0.9)] md:grid-cols-6">
              {/* Cell 1 (Span 4): Bespoke Optical Packet Slicer Schematic */}
              <SpotlightCard className="flex flex-col justify-between p-7 sm:p-9 md:col-span-4">
                <div>
                  <h3 className="font-display text-xl font-bold tracking-[-0.025em] text-white sm:text-2xl">
                    {t.capabilities.cards.reality.title}
                  </h3>
                  <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-zinc-400">
                    {t.capabilities.cards.reality.desc}
                  </p>
                </div>

                {/* Custom Hardware Packet Slicer Diagram */}
                <div
                  dir="ltr"
                  className="mt-8 overflow-hidden rounded-xl border border-white/[0.075] bg-[#07090E] p-4 sm:p-5"
                >
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-3 font-mono-tech text-[10.5px]">
                    <span className="text-zinc-400">
                      OUTBOUND <span className="text-zinc-200">:443</span> · xtls-rprx-vision
                    </span>
                    <span className="rounded bg-white/[0.05] px-2 py-0.5 text-zinc-300">
                      finalmask · tlshello
                    </span>
                  </div>

                  <div className="mt-4 grid items-center gap-3 sm:grid-cols-12">
                    {/* Raw Frame */}
                    <div className="rounded-lg border border-white/[0.09] bg-[#0E121B] px-3 py-2.5 sm:col-span-4">
                      <div className="font-mono-tech text-[9.5px] text-zinc-500">RAW RECORD</div>
                      <div className="font-mono-tech mt-0.5 text-xs font-medium text-zinc-100">
                        517 B ClientHello
                      </div>
                    </div>

                    {/* Optical Slicer Blades */}
                    <div className="grid grid-cols-4 gap-1.5 sm:col-span-5">
                      {[
                        { off: '0x00', sz: '12 B', h: 'h-7' },
                        { off: '0x0C', sz: '15 B', h: 'h-9' },
                        { off: '0x1B', sz: '11 B', h: 'h-6' },
                        { off: '0x26', sz: '18 B', h: 'h-8' },
                      ].map((seg) => (
                        <div
                          key={seg.off}
                          className="flex flex-col items-center justify-end rounded-md border border-[#38BDF8]/25 bg-gradient-to-b from-[#38BDF8]/[0.12] to-transparent px-1.5 py-2"
                        >
                          <div className={`w-1 rounded-full bg-[#38BDF8]/70 ${seg.h}`} />
                          <span className="font-mono-tech mt-1.5 text-[10px] font-medium text-zinc-200">
                            {seg.sz}
                          </span>
                          <span className="font-mono-tech text-[8.5px] text-zinc-500">
                            {seg.off}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Verified Pass */}
                    <div className="rounded-lg border border-[#10B981]/25 bg-[#10B981]/[0.06] px-3 py-2.5 text-center sm:col-span-3">
                      <div className="font-mono-tech text-[9.5px] text-[#34D399]/80">TSPU DPI</div>
                      <div className="font-mono-tech mt-0.5 text-xs font-semibold text-[#34D399]">
                        UNDETECTED
                      </div>
                    </div>
                  </div>

                  <div className="relative mt-3.5 h-[2px] w-full overflow-hidden rounded-full bg-white/[0.05]">
                    <div className="animate-packet absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#38BDF8] to-transparent" />
                  </div>
                </div>
              </SpotlightCard>

              {/* Cell 2 (Span 2): Live Multi-Endpoint AI Verification Matrix */}
              <SpotlightCard className="flex flex-col justify-between p-7 sm:p-9 md:col-span-2">
                <div>
                  <h3 className="font-display text-xl font-bold tracking-[-0.025em] text-white">
                    {t.capabilities.cards.gemini.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
                    {t.capabilities.cards.gemini.desc}
                  </p>
                </div>

                <div
                  dir="ltr"
                  className="mt-7 divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.075] bg-[#07090E] font-mono-tech text-[11px]"
                >
                  {[
                    { host: 'gemini.google.com', code: '200 OK', bar: 'w-4/5' },
                    { host: 'chatgpt.com', code: '200 OK', bar: 'w-3/4' },
                    { host: 'youtube.com', code: '4K HDR', bar: 'w-5/6' },
                  ].map((row) => (
                    <div key={row.host} className="px-3.5 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-zinc-300">{row.host}</span>
                        <span className="shrink-0 text-[10px] font-medium text-[#34D399]">
                          {row.code}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.05]">
                        <div className={`h-full rounded-full bg-white/30 ${row.bar}`} />
                      </div>
                    </div>
                  ))}
                </div>
              </SpotlightCard>

              {/* Cell 3 (Span 2): Dual-Lane Russian Split-Tunnel Switchboard */}
              <SpotlightCard className="flex flex-col justify-between p-7 sm:p-8 md:col-span-2">
                <div>
                  <h3 className="font-display text-lg font-bold tracking-[-0.02em] text-white">
                    {t.capabilities.cards.split.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                    {t.capabilities.cards.split.desc}
                  </p>
                </div>

                <div
                  dir="ltr"
                  className="mt-6 rounded-xl border border-white/[0.075] bg-[#07090E] p-3.5"
                >
                  <div className="flex items-center justify-between font-mono-tech text-[10px]">
                    <span className="text-zinc-400">DIRECT · RU ISP</span>
                    <span className="text-zinc-300">~8 ms</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {['Sber', 'T-Bank', 'VTB', 'Ozon', 'WB', 'Gosuslugi'].map((b) => (
                      <span
                        key={b}
                        className="font-mono-tech rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10.5px] text-zinc-200"
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                </div>
              </SpotlightCard>

              {/* Cell 4 (Span 2): Segmented 60-Minute Watchdog Timeline */}
              <SpotlightCard className="flex flex-col justify-between p-7 sm:p-8 md:col-span-2">
                <div>
                  <h3 className="font-display text-lg font-bold tracking-[-0.02em] text-white">
                    {t.capabilities.cards.rotation.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                    {t.capabilities.cards.rotation.desc}
                  </p>
                </div>

                <div
                  dir="ltr"
                  className="mt-6 rounded-xl border border-white/[0.075] bg-[#07090E] p-3.5"
                >
                  <div className="flex items-end justify-between gap-1">
                    {[55, 80, 65, 95, 70, 88, 100, 75, 92, 85, 68, 100].map((h, idx) => (
                      <span
                        key={idx}
                        style={{ height: `${Math.round(h * 0.24)}px` }}
                        className={`flex-1 rounded-xs ${
                          idx % 4 === 3 ? 'bg-[#38BDF8]' : 'bg-white/18'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="font-mono-tech mt-2.5 flex items-center justify-between text-[10px] text-zinc-400">
                    <span>20m prune</span>
                    <span className="text-zinc-200">60m rotation</span>
                  </div>
                </div>
              </SpotlightCard>

              {/* Cell 5 (Span 2): Hardware Cryptographic Happ Vault Token */}
              <SpotlightCard className="flex flex-col justify-between p-7 sm:p-8 md:col-span-2">
                <div>
                  <h3 className="font-display text-lg font-bold tracking-[-0.02em] text-white">
                    {t.capabilities.cards.happ.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                    {t.capabilities.cards.happ.desc}
                  </p>
                </div>

                <div
                  dir="ltr"
                  className="mt-6 rounded-xl border border-white/[0.075] bg-[#07090E] p-3.5 font-mono-tech"
                >
                  <div className="flex items-center justify-between text-[10px] text-zinc-500">
                    <span className="inline-flex items-center gap-1 text-zinc-300">
                      <Lock className="h-3 w-3 text-zinc-400" />
                      <span>Hide-Settings: 1</span>
                    </span>
                    <span>crypt5</span>
                  </div>
                  <div className="mt-2 truncate rounded border border-white/[0.06] bg-white/[0.025] px-2.5 py-1.5 text-[11px] text-zinc-300">
                    happ://crypt5/••••••••••••
                  </div>
                </div>
              </SpotlightCard>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 4. ENGINE — Interactive Split-Tunnel Inspector & Connected Verification Spine */}
      <div className="relative z-10">
        <EngineShowcase activeServers={activeServers} avgPing={avgPing} />
      </div>

      {/* 5. PRICING — Centered Editorial Header + Asymmetric Machined-Glass Comparison */}
      <section
        id="pricing"
        className="relative z-10 scroll-mt-24 py-24 sm:py-32"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-px max-w-5xl bg-gradient-to-r from-transparent via-white/[0.12] to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_48%_100%_at_50%_0%,rgba(56,189,248,0.06),transparent_76%)]"
        />
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="mx-auto max-w-2xl text-center">
              <div className="mb-3 text-xs font-medium tracking-wide text-zinc-400">
                {t.pricing.eyebrow}
              </div>
              <h2 className="font-display text-3xl font-bold tracking-[-0.035em] text-white sm:text-5xl sm:leading-[1.08]">
                {t.pricing.title}
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-zinc-400 sm:text-base">
                {t.pricing.subtitle}
              </p>
            </div>
          </Reveal>

          {/* Elevated Two-Card Pricing Stage */}
          <Reveal delayMs={80}>
            <div className="mx-auto mt-14 grid max-w-4xl gap-6 md:grid-cols-2">
              {/* 1 Month Plan (Quiet Matte Obsidian) */}
              <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0C0F16]/90 p-8 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] sm:p-9">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-display text-lg font-semibold text-zinc-100">
                      {t.pricing.plan1m.name}
                    </span>
                    <span dir="ltr" className="font-mono-tech text-[11px] text-zinc-500">
                      30d
                    </span>
                  </div>

                  <div className="mt-6 flex items-baseline gap-2.5">
                    <span
                      dir="ltr"
                      className="font-display text-5xl font-bold tracking-[-0.04em] text-white"
                    >
                      {t.pricing.plan1m.price}
                    </span>
                    <span className="text-xs text-zinc-500">
                      {t.pricing.plan1m.period}
                    </span>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-zinc-400">
                    {t.pricing.plan1m.desc}
                  </p>

                  <ul className="mt-8 space-y-3 border-t border-white/[0.07] pt-7">
                    {t.pricing.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-3 text-sm text-zinc-300">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => openCheckout('1m')}
                  className="btn-secondary mt-9 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-semibold"
                >
                  <span>{t.pricing.buyBtn}</span>
                  <ArrowRight className={`h-4 w-4 ${arrowFlip}`} />
                </button>
              </div>

              {/* 3 Months Plan (Featured — Luminous Platinum-Ice Specular Bezel) */}
              <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.16] bg-gradient-to-b from-[#151B27] via-[#0F131D] to-[#0B0E15] p-8 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_32px_80px_-28px_rgba(0,0,0,0.95)] sm:p-9">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent"
                />

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-lg font-semibold text-white">
                      {t.pricing.plan3m.name}
                    </span>
                    <span className="rounded-full border border-white/20 bg-white/[0.08] px-3 py-0.5 text-[10.5px] font-semibold text-white">
                      {t.pricing.bestValue}
                    </span>
                  </div>

                  <div className="mt-6 flex items-baseline gap-2.5">
                    <span
                      dir="ltr"
                      className="font-display text-5xl font-bold tracking-[-0.04em] text-white"
                    >
                      {t.pricing.plan3m.price}
                    </span>
                    <span className="text-xs text-zinc-400">
                      {t.pricing.plan3m.period}
                    </span>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-zinc-300">
                    {t.pricing.plan3m.desc}
                  </p>

                  <ul className="mt-8 space-y-3 border-t border-white/[0.09] pt-7">
                    {t.pricing.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-3 text-sm text-zinc-100">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => openCheckout('3m')}
                  className="btn-primary mt-9 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-semibold"
                >
                  <span>{t.pricing.buyBtn}</span>
                  <ArrowRight className={`h-4 w-4 ${arrowFlip}`} />
                </button>
              </div>
            </div>
          </Reveal>

          <p className="mx-auto mt-6 max-w-4xl text-center text-xs leading-relaxed text-zinc-500">
            {t.pricing.fairUseFootnote}
          </p>

          {/* Integrated Architectural Activation Vault */}
          <Reveal delayMs={100}>
            <div
              id="activate"
              className="scroll-mt-24 mx-auto mt-14 grid max-w-4xl items-center gap-8 rounded-2xl border border-white/[0.09] bg-[#0C0F17]/95 p-7 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] sm:p-9 lg:grid-cols-12"
            >
              <div className="lg:col-span-5">
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                  <KeyRound className="h-3.5 w-3.5 text-zinc-300" />
                  <span>{t.activation.eyebrow}</span>
                </div>
                <h3 className="font-display mt-2 text-2xl font-bold tracking-[-0.025em] text-white">
                  {t.activation.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                  {t.activation.subtitle}
                </p>
              </div>
              <div className="lg:col-span-7">
                <ActivationForm />
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 6. APPS — Cross-Platform Happ Client Deployment */}
      <section
        id="apps"
        className="relative z-10 scroll-mt-24 py-24 sm:py-32"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-px max-w-5xl bg-gradient-to-r from-transparent via-white/[0.11] to-transparent"
        />
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7">
                <div className="mb-3 text-xs font-medium tracking-wide text-zinc-400">
                  {t.apps.eyebrow}
                </div>
                <h2 className="font-display text-3xl font-bold tracking-[-0.035em] text-white sm:text-5xl sm:leading-[1.08]">
                  {t.apps.title}
                </h2>
              </div>
              <div className="lg:col-span-5">
                <p className="text-sm leading-relaxed text-zinc-400 sm:text-base">
                  {t.apps.subtitle}
                </p>
              </div>
            </div>
          </Reveal>

          {/* 4-Column Hairline App Grid */}
          <Reveal delayMs={80}>
            <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.075] sm:grid-cols-2 lg:grid-cols-4">
              {HAPP_APPS.map((app) => {
                const Glyph = app.glyph;
                return (
                  <a
                    key={app.name}
                    href={app.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="spotlight-cell group flex flex-col justify-between p-6 transition hover:bg-[#131823]"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.03] text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition group-hover:border-white/25 group-hover:text-white">
                          <Glyph className="h-5 w-5" />
                        </div>
                        <ArrowUpRight className="h-4 w-4 text-zinc-600 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
                      </div>
                      <h3 className="font-display mt-5 text-lg font-bold text-white">
                        {app.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-zinc-500">{app.subtitle}</p>
                    </div>

                    <div className="mt-6 flex items-center justify-between border-t border-white/[0.06] pt-3.5">
                      <span dir="ltr" className="font-mono-tech text-[10px] text-zinc-500">
                        {app.badge}
                      </span>
                      <span className="text-xs font-medium text-zinc-300 transition group-hover:text-white">
                        {t.apps.download}
                      </span>
                    </div>
                  </a>
                );
              })}
            </div>
          </Reveal>

          {/* Connected 3-Step Horizontal Deployment Rail */}
          <Reveal delayMs={120}>
            <div className="mt-14 grid gap-8 border-t border-white/[0.07] pt-10 md:grid-cols-3">
              {t.apps.steps.map((step) => (
                <div key={step.num} className="relative">
                  <span
                    dir="ltr"
                    className="font-mono-tech inline-flex h-6 items-center rounded-md border border-white/[0.1] bg-white/[0.03] px-2 text-[11px] font-medium text-zinc-300"
                  >
                    {step.num}
                  </span>
                  <h4 className="font-display mt-3 text-base font-bold text-white">
                    {step.title}
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{step.desc}</p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* 7. FAQ — Two-Column Swiss Editorial Split */}
      <section
        id="faq"
        className="relative z-10 scroll-mt-24 py-24 sm:py-32"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-px max-w-5xl bg-gradient-to-r from-transparent via-white/[0.11] to-transparent"
        />
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-12">
            <Reveal className="lg:col-span-4">
              <div className="lg:sticky lg:top-28">
                <div className="mb-3 text-xs font-medium tracking-wide text-zinc-400">
                  {t.faq.eyebrow}
                </div>
                <h2 className="font-display text-3xl font-bold tracking-[-0.035em] text-white sm:text-4xl">
                  {t.faq.title}
                </h2>
              </div>
            </Reveal>

            <Reveal delayMs={70} className="lg:col-span-8">
              <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
                {t.faq.items.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={item.q}>
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="flex w-full cursor-pointer items-center justify-between gap-4 py-5 text-start transition hover:text-white"
                      >
                        <span className="font-display text-sm font-semibold text-zinc-100 sm:text-base">
                          {item.q}
                        </span>
                        <Plus
                          className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-200 ${
                            isOpen ? 'rotate-45 text-white' : ''
                          }`}
                        />
                      </button>

                      <div className="accordion-body" data-open={isOpen}>
                        <div>
                          <p className="pb-5 text-sm leading-relaxed text-zinc-400">
                            {item.a}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Architectural Minimal Footer */}
      <footer className="relative z-10 border-t border-white/[0.065] bg-[#07080C]/95 py-12">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-4 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex flex-col items-center gap-2 sm:items-start">
            <BrandLogo size="sm" />
            <p className="text-xs text-zinc-500">{t.footer.tagline}</p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-zinc-400">
            <button
              type="button"
              onClick={() => setActivateModalOpen(true)}
              className="cursor-pointer transition hover:text-white"
            >
              {t.footer.activateLink}
            </button>
            <Link to="/profile" className="transition hover:text-white">
              {t.footer.profileLink}
            </Link>
            <a href="#pricing" className="transition hover:text-white">
              {t.nav.pricing}
            </a>
            <span className="text-zinc-600">{t.footer.rights}</span>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <ActivationModal
        open={activateModalOpen}
        onClose={() => setActivateModalOpen(false)}
      />
      <GgselCheckoutModal
        plan={checkoutPlan}
        onClose={() => setCheckoutPlan(null)}
        onOpenActivate={() => setActivateModalOpen(true)}
      />
    </div>
  );
}
