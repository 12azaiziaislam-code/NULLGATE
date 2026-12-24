import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Download,
  KeyRound,
  Lock,
  Menu,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Split,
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
  'Google Gemini',
  'ChatGPT',
  'YouTube 4K',
  'Instagram',
  'Discord',
  'Telegram',
];

// All 4 download links live-verified HTTP 200 OK
const HAPP_APPS = [
  {
    name: 'Android',
    subtitle: 'Official GitHub APK',
    href: 'https://github.com/Happ-proxy/happ-android/releases/latest',
    glyph: AndroidGlyph,
    badge: 'v4.x • Direct APK',
  },
  {
    name: 'iOS / iPadOS',
    subtitle: 'Apple App Store',
    href: 'https://apps.apple.com/app/happ-proxy-utility/id6504287215',
    glyph: AppleGlyph,
    badge: 'iOS 15+ • Native',
  },
  {
    name: 'Windows',
    subtitle: 'Desktop x64 / ARM64',
    href: 'https://github.com/Happ-proxy/happ-desktop/releases/latest',
    glyph: WindowsGlyph,
    badge: 'Win 10/11 • TUN',
  },
  {
    name: 'macOS',
    subtitle: 'Apple Silicon & Intel',
    href: 'https://github.com/Happ-proxy/happ-desktop/releases/latest',
    glyph: MacDesktopGlyph,
    badge: 'macOS 12+ • DMG',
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
    <div className="relative min-h-screen bg-[#111216] text-slate-100">
      {/* Creative Architectural Portal Ring & Coordinate Grid Site Backdrop */}
      <SiteBackdrop />

      {/* 1. Flush Full-Width Studio Header */}
      <header className="studio-header sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="#" className="shrink-0">
            <BrandLogo size="sm" />
          </a>

          <nav className="hidden items-center gap-7 lg:flex">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-[13px] font-medium text-slate-300 transition hover:text-white"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <LanguageSwitcher compact />

            {hasProfileSession && (
              <Link
                to="/profile"
                className="hidden items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-100 transition hover:border-white/25 hover:bg-white/[0.08] sm:inline-flex"
              >
                <User className="h-3.5 w-3.5 text-[#10B981]" />
                <span>{t.nav.profile}</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setActivateModalOpen(true)}
              className="btn-primary hidden cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold sm:inline-flex"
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

        {/* Clean Flush Mobile Menu */}
        {mobileMenuOpen && (
          <div className="border-t border-white/[0.07] bg-[#07090D] px-4 py-4 lg:hidden">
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
                  <User className="h-4 w-4 text-[#10B981]" />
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
                  <Download className="h-4 w-4 text-[#2DD4BF]" />
                  <span>{t.nav.installApp}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* 2. Asymmetric Flagship Hero with Luminous Studio Backdrop & Interactive Topology */}
      <section className="relative z-10 overflow-hidden pt-16 pb-20 sm:pt-24 sm:pb-28">
        {/* Rich multi-stop Arctic Midnight Aurora (ZERO CSS blur -> 60fps on weak devices) */}
        <div
          aria-hidden="true"
          className="ambient-hero-aurora pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden="true"
          className="dot-matrix pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-45"
          style={{
            maskImage: 'radial-gradient(ellipse 80% 65% at 50% 25%, black 10%, transparent 80%)',
            WebkitMaskImage: 'radial-gradient(ellipse 80% 65% at 50% 25%, black 10%, transparent 80%)',
          }}
        />

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Editorial Copy Column */}
            <div className="lg:col-span-6">
              {/* Crisp Luminous Status Telemetry Pill */}
              <div className="mb-6 inline-flex max-w-full items-center gap-2.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-3.5 py-1.5 text-xs">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#34D399] opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#34D399]" />
                </span>
                <span className="font-mono-tech truncate text-[11px] font-semibold tracking-[0.06em] text-[#D1D5DF]">
                  {activeServers > 0
                    ? t.hero.badgeActive(activeServers)
                    : t.hero.badgeFallback}
                </span>
              </div>

              {/* Commanding Swiss Two-Tone Editorial Headline */}
              <h1 className="font-display text-4xl font-bold tracking-[-0.04em] text-white sm:text-5xl lg:text-[3.75rem] lg:leading-[1.04]">
                {t.hero.headlineLine1}
                <span className="text-brand-gradient mt-1 block">
                  {t.hero.headlineLine2}
                </span>
              </h1>

              <p className="mt-6 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base sm:leading-7">
                {t.hero.subheadline}
              </p>

              {/* High-Contrast Flagship Actions */}
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <a
                  href="#pricing"
                  className="btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-bold"
                >
                  <span>{t.hero.ctaPrimary}</span>
                  <ArrowRight className={`h-4 w-4 ${arrowFlip}`} />
                </a>

                <button
                  type="button"
                  onClick={() => setActivateModalOpen(true)}
                  className="btn-secondary inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold"
                >
                  <KeyRound className="h-4 w-4 text-[#A1A6B3]" />
                  <span>{t.hero.ctaSecondary}</span>
                </button>
              </div>

              {/* Elevated Frosted Hero Telemetry Strip */}
              <div className="mt-10 grid grid-cols-3 divide-x divide-slate-400/15 overflow-hidden rounded-2xl border border-white/[0.09] bg-[#181A20]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                <div className="px-4 py-4">
                  <div dir="ltr" className="font-mono-tech text-xl font-bold text-white sm:text-2xl">
                    {activeServers > 0 ? activeServers : '100+'}
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-slate-400">
                    {t.hero.metricNodes}
                  </div>
                </div>
                <div className="px-4 py-4">
                  <div dir="ltr" className="font-mono-tech text-xl font-bold text-[#34D399] sm:text-2xl">
                    {avgPing ? `${avgPing} ms` : '~60 ms'}
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-slate-400">
                    {t.hero.metricPing}
                  </div>
                </div>
                <div className="px-4 py-4">
                  <div className="font-mono-tech text-lg font-bold text-[#2DD4BF] sm:text-xl">
                    {t.hero.metricRotationVal}
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-slate-400">
                    {t.hero.metricRotation}
                  </div>
                </div>
              </div>
            </div>

            {/* Illuminated Interactive Network Canvas Centerpiece */}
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

      {/* Architectural Platform Verification Rail + Live 24-Country SVG Network */}
      <div className="border-y border-white/[0.08] bg-[#14161B]/90">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-4 sm:flex-row sm:px-6 lg:px-8">
          <span className="font-mono-tech shrink-0 text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
            {t.platformsStrip.label}
          </span>
          <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-2">
            {VERIFIED_PLATFORMS.map((platform) => (
              <span
                key={platform}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399]" />
                <span>{platform}</span>
              </span>
            ))}
          </div>
        </div>

        {stats && stats.countries.length > 0 && (
          <div className="border-t border-white/[0.07] bg-[#13151B]/85">
            <div className="no-scrollbar mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-4 py-3 sm:px-6 lg:px-8">
              {stats.countries.map((c) => (
                <span
                  key={c.country_code}
                  dir="ltr"
                  className="font-mono-tech inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#1B1E25] px-2.5 py-1 text-[11px] text-slate-200"
                >
                  <CountryFlag code={c.country_code} name={c.country_name} size="xs" />
                  <span>{c.country_name}</span>
                  <span className="font-semibold text-[#34D399]">{c.min_ping_ms}ms</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. 01 / CAPABILITIES — Unified Architectural Hairline Bento */}
      <section id="capabilities" className="scroll-mt-24 py-24 sm:py-32">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7">
                <div className="font-mono-tech mb-4 flex items-center gap-3 text-[11px] font-medium tracking-[0.16em] text-zinc-500 uppercase">
                  <span className="text-[#2DD4BF]">01</span>
                  <span className="h-px w-8 bg-white/15" />
                  <span>{t.capabilities.eyebrow}</span>
                </div>
                <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-white sm:text-5xl sm:leading-[1.06]">
                  {t.capabilities.title}
                </h2>
              </div>
              <div className="lg:col-span-5">
                <p className="text-sm leading-relaxed text-zinc-400 sm:text-base">
                  {t.capabilities.subtitle}
                </p>
              </div>
            </div>
          </Reveal>

          {/* Unified Hairline Architectural Grid (Linear / Vercel style — shared 1px dividers!) */}
          <Reveal delayMs={80}>
            <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.08] md:grid-cols-6">
              {/* Tile 1 (Span 4): VLESS REALITY + Finalmask */}
              <SpotlightCard className="p-7 sm:p-8 md:col-span-4">
                <div className="flex items-center justify-between">
                  <span dir="ltr" className="font-mono-tech text-[10px] font-semibold tracking-[0.16em] text-[#2DD4BF]">
                    {t.capabilities.cards.reality.tag}
                  </span>
                  <ShieldCheck className="h-4 w-4 text-zinc-500" />
                </div>
                <h3 className="font-display mt-4 text-xl font-bold tracking-[-0.02em] text-white sm:text-2xl">
                  {t.capabilities.cards.reality.title}
                </h3>
                <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-zinc-400">
                  {t.capabilities.cards.reality.desc}
                </p>

                {/* Crisp Micro Packet Fragmentation Visualizer */}
                <div dir="ltr" className="mt-7 rounded-xl border border-white/[0.07] bg-[#06080D] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px]">
                    <span className="rounded border border-white/12 bg-white/[0.03] px-2.5 py-1 text-zinc-200">
                      TLS ClientHello
                    </span>
                    <div className="flex items-center gap-1.5">
                      {['12B', '14B', '16B', '18B'].map((sz) => (
                        <span
                          key={sz}
                          className="rounded border border-[#2DD4BF]/30 bg-[#2DD4BF]/[0.08] px-2 py-0.5 text-[10px] text-[#2DD4BF]"
                        >
                          {sz}
                        </span>
                      ))}
                    </div>
                    <span className="rounded border border-[#10B981]/30 bg-[#10B981]/[0.08] px-2.5 py-1 text-[10px] font-semibold text-[#10B981]">
                      TSPU BYPASSED
                    </span>
                  </div>
                  <div className="relative mt-3 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                    <div className="animate-packet absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#2DD4BF] to-transparent" />
                  </div>
                </div>
              </SpotlightCard>

              {/* Tile 2 (Span 2): Live Gemini AI Check */}
              <SpotlightCard className="flex flex-col justify-between p-7 sm:p-8 md:col-span-2">
                <div>
                  <div className="flex items-center justify-between">
                    <span dir="ltr" className="font-mono-tech text-[10px] font-semibold tracking-[0.16em] text-[#10B981]">
                      {t.capabilities.cards.gemini.tag}
                    </span>
                    <Sparkles className="h-4 w-4 text-zinc-500" />
                  </div>
                  <h3 className="font-display mt-4 text-xl font-bold tracking-[-0.02em] text-white">
                    {t.capabilities.cards.gemini.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
                    {t.capabilities.cards.gemini.desc}
                  </p>
                </div>

                <div
                  dir="ltr"
                  className="font-mono-tech mt-6 space-y-1.5 rounded-xl border border-white/[0.07] bg-[#06080D] p-3 text-[11px]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">GET /app</span>
                    <span className="font-semibold text-[#10B981]">200 OK</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-zinc-500">
                    <span>captcha / geo-block</span>
                    <span className="text-zinc-300">0 detected</span>
                  </div>
                </div>
              </SpotlightCard>

              {/* Tile 3 (Span 2): Smart RU Split-Tunneling */}
              <SpotlightCard className="flex flex-col justify-between p-7 sm:p-8 md:col-span-2">
                <div>
                  <div className="flex items-center justify-between">
                    <span dir="ltr" className="font-mono-tech text-[10px] font-semibold tracking-[0.16em] text-zinc-400">
                      {t.capabilities.cards.split.tag}
                    </span>
                    <Split className="h-4 w-4 text-zinc-500" />
                  </div>
                  <h3 className="font-display mt-4 text-lg font-bold tracking-[-0.02em] text-white">
                    {t.capabilities.cards.split.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                    {t.capabilities.cards.split.desc}
                  </p>
                </div>
                <div className="mt-5 flex flex-wrap gap-1.5">
                  {['Sber', 'T-Bank', 'VTB', 'Ozon', 'WB', 'Gosuslugi'].map((b) => (
                    <span
                      key={b}
                      className="font-mono-tech rounded border border-white/[0.08] bg-[#06080D] px-2 py-0.5 text-[10px] text-zinc-300"
                    >
                      {b}
                    </span>
                  ))}
                </div>
              </SpotlightCard>

              {/* Tile 4 (Span 2): Hourly Auto-Rotation */}
              <SpotlightCard className="flex flex-col justify-between p-7 sm:p-8 md:col-span-2">
                <div>
                  <div className="flex items-center justify-between">
                    <span dir="ltr" className="font-mono-tech text-[10px] font-semibold tracking-[0.16em] text-[#2DD4BF]">
                      {t.capabilities.cards.rotation.tag}
                    </span>
                    <RefreshCw className="animate-slow-spin h-4 w-4 text-zinc-500" />
                  </div>
                  <h3 className="font-display mt-4 text-lg font-bold tracking-[-0.02em] text-white">
                    {t.capabilities.cards.rotation.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                    {t.capabilities.cards.rotation.desc}
                  </p>
                </div>
                <div dir="ltr" className="font-mono-tech mt-5 flex items-center justify-between rounded-lg border border-white/[0.07] bg-[#06080D] px-3 py-2 text-[11px]">
                  <span className="text-zinc-500">interval</span>
                  <span className="font-semibold text-[#2DD4BF]">every 60m</span>
                </div>
              </SpotlightCard>

              {/* Tile 5 (Span 2): Encrypted Happ Integration */}
              <SpotlightCard className="flex flex-col justify-between p-7 sm:p-8 md:col-span-2">
                <div>
                  <div className="flex items-center justify-between">
                    <span dir="ltr" className="font-mono-tech text-[10px] font-semibold tracking-[0.16em] text-[#10B981]">
                      {t.capabilities.cards.happ.tag}
                    </span>
                    <Lock className="h-4 w-4 text-zinc-500" />
                  </div>
                  <h3 className="font-display mt-4 text-lg font-bold tracking-[-0.02em] text-white">
                    {t.capabilities.cards.happ.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                    {t.capabilities.cards.happ.desc}
                  </p>
                </div>
                <div
                  dir="ltr"
                  className="font-mono-tech mt-5 truncate rounded-lg border border-white/[0.07] bg-[#06080D] px-3 py-2 text-[11px] text-zinc-400"
                >
                  happ://crypt5/•••••••••
                </div>
              </SpotlightCard>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 4. 02 / ENGINE — Interactive Routing Lab & 4-Stage Pipeline */}
      <EngineShowcase activeServers={activeServers} avgPing={avgPing} />

      {/* 5. 03 / PRICING — Architectural Two-Column Comparison */}
      <section
        id="pricing"
        className="scroll-mt-24 border-t border-white/[0.07] py-24 sm:py-32"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7">
                <div className="font-mono-tech mb-4 flex items-center gap-3 text-[11px] font-medium tracking-[0.16em] text-zinc-500 uppercase">
                  <span className="text-[#2DD4BF]">03</span>
                  <span className="h-px w-8 bg-white/15" />
                  <span>{t.pricing.eyebrow}</span>
                </div>
                <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-white sm:text-5xl sm:leading-[1.06]">
                  {t.pricing.title}
                </h2>
              </div>
              <div className="lg:col-span-5">
                <p className="text-sm leading-relaxed text-zinc-400 sm:text-base">
                  {t.pricing.subtitle}
                </p>
              </div>
            </div>
          </Reveal>

          {/* Unified Architectural Split Pricing Frame */}
          <Reveal delayMs={80}>
            <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-white/[0.09] bg-white/[0.09] md:grid-cols-2">
              {/* 1 Month Plan */}
              <div className="flex flex-col justify-between bg-[#080A0F] p-8 sm:p-10">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xl font-bold text-white">
                      {t.pricing.plan1m.name}
                    </span>
                    <span dir="ltr" className="font-mono-tech text-xs text-zinc-500">
                      30 DAYS
                    </span>
                  </div>

                  <div className="mt-6 flex items-baseline gap-2.5">
                    <span dir="ltr" className="font-display text-5xl font-bold tracking-[-0.04em] text-white">
                      {t.pricing.plan1m.price}
                    </span>
                    <span className="font-mono-tech text-xs text-zinc-500">
                      {t.pricing.plan1m.period}
                    </span>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-zinc-400">
                    {t.pricing.plan1m.desc}
                  </p>

                  <ul className="mt-8 space-y-3.5 border-t border-white/[0.07] pt-7">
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

              {/* 3 Months Plan (Featured — subtle specular top light, crisp white primary button) */}
              <div className="relative flex flex-col justify-between bg-gradient-to-b from-[#0E131C] to-[#080A0F] p-8 sm:p-10">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
                  style={{
                    background:
                      'linear-gradient(90deg, transparent 0%, #2DD4BF 50%, transparent 100%)',
                  }}
                />

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-xl font-bold text-white">
                      {t.pricing.plan3m.name}
                    </span>
                    <span className="font-mono-tech rounded border border-[#2DD4BF]/35 bg-[#2DD4BF]/10 px-2.5 py-1 text-[10px] font-bold tracking-wider text-[#2DD4BF]">
                      {t.pricing.bestValue}
                    </span>
                  </div>

                  <div className="mt-6 flex items-baseline gap-2.5">
                    <span dir="ltr" className="font-display text-5xl font-bold tracking-[-0.04em] text-white">
                      {t.pricing.plan3m.price}
                    </span>
                    <span className="font-mono-tech text-xs text-zinc-400">
                      {t.pricing.plan3m.period}
                    </span>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-zinc-300">
                    {t.pricing.plan3m.desc}
                  </p>

                  <ul className="mt-8 space-y-3.5 border-t border-white/[0.09] pt-7">
                    {t.pricing.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-3 text-sm text-zinc-100">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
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

          <p className="mt-5 text-xs leading-relaxed text-zinc-500">
            {t.pricing.fairUseFootnote}
          </p>

          {/* Integrated Architectural Activation Strip */}
          <Reveal delayMs={100}>
            <div
              id="activate"
              className="scroll-mt-24 mt-14 grid items-center gap-8 rounded-2xl border border-white/[0.09] bg-[#080A0F] p-7 sm:p-9 lg:grid-cols-12"
            >
              <div className="lg:col-span-5">
                <div className="font-mono-tech flex items-center gap-2 text-[10px] font-semibold tracking-[0.16em] text-[#2DD4BF] uppercase">
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>{t.activation.eyebrow}</span>
                </div>
                <h3 className="font-display mt-2.5 text-2xl font-bold tracking-[-0.02em] text-white">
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

      {/* 6. 04 / APPS — Verified Cross-Platform Happ Deployment */}
      <section
        id="apps"
        className="scroll-mt-24 border-t border-white/[0.07] py-24 sm:py-32"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7">
                <div className="font-mono-tech mb-4 flex items-center gap-3 text-[11px] font-medium tracking-[0.16em] text-zinc-500 uppercase">
                  <span className="text-[#2DD4BF]">04</span>
                  <span className="h-px w-8 bg-white/15" />
                  <span>{t.apps.eyebrow}</span>
                </div>
                <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-white sm:text-5xl sm:leading-[1.06]">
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

          {/* Unified 4-Column Hairline App Grid with Authentic Brand Glyphs */}
          <Reveal delayMs={80}>
            <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-2 lg:grid-cols-4">
              {HAPP_APPS.map((app) => {
                const Glyph = app.glyph;
                return (
                  <a
                    key={app.name}
                    href={app.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="spotlight-cell group flex flex-col justify-between p-6 transition hover:bg-[#0D1017]"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-zinc-200 transition group-hover:border-white/25 group-hover:text-white">
                          <Glyph className="h-5 w-5" />
                        </div>
                        <ArrowUpRight className="h-4 w-4 text-zinc-600 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
                      </div>
                      <h3 className="font-display mt-5 text-lg font-bold text-white">
                        {app.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-zinc-500">{app.subtitle}</p>
                    </div>

                    <div className="mt-6 flex items-center justify-between border-t border-white/[0.07] pt-3.5">
                      <span dir="ltr" className="font-mono-tech text-[10px] text-zinc-500">
                        {app.badge}
                      </span>
                      <span className="text-xs font-semibold text-zinc-200 transition group-hover:text-[#2DD4BF]">
                        {t.apps.download}
                      </span>
                    </div>
                  </a>
                );
              })}
            </div>
          </Reveal>

          {/* Connected 3-Step Editorial Timeline */}
          <Reveal delayMs={120}>
            <div className="mt-12 grid gap-8 border-t border-white/[0.07] pt-10 md:grid-cols-3">
              {t.apps.steps.map((step) => (
                <div key={step.num} className="relative">
                  <div className="font-mono-tech text-xs font-bold text-[#2DD4BF]">
                    {step.num}
                  </div>
                  <h4 className="font-display mt-2 text-base font-bold text-white">
                    {step.title}
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{step.desc}</p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* 7. 05 / FAQ — Two-Column Editorial Split (Stripe / Linear Style) */}
      <section
        id="faq"
        className="scroll-mt-24 border-t border-white/[0.07] py-24 sm:py-32"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-12">
            <Reveal className="lg:col-span-4">
              <div className="lg:sticky lg:top-28">
                <div className="font-mono-tech mb-4 flex items-center gap-3 text-[11px] font-medium tracking-[0.16em] text-zinc-500 uppercase">
                  <span className="text-[#2DD4BF]">05</span>
                  <span className="h-px w-8 bg-white/15" />
                  <span>{t.faq.eyebrow}</span>
                </div>
                <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-white sm:text-4xl">
                  {t.faq.title}
                </h2>
              </div>
            </Reveal>

            <Reveal delayMs={70} className="lg:col-span-8">
              <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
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
                            isOpen ? 'rotate-45 text-[#2DD4BF]' : ''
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
      <footer className="border-t border-white/[0.07] bg-[#06080D] py-12">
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
