import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Download,
  ExternalLink,
  Globe,
  KeyRound,
  Laptop,
  Lock,
  Menu,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Split,
  User,
  X,
} from 'lucide-react';
import { ActivationForm, ActivationModal } from '../components/ActivationForm';
import { AuroraBackground } from '../components/AuroraBackground';
import { BrandLogo } from '../components/BrandLogo';
import { EngineShowcase } from '../components/EngineShowcase';
import {
  GgselCheckoutModal,
  type SelectedCheckoutPlan,
} from '../components/GgselCheckoutModal';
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

const HAPP_APPS = [
  {
    name: 'Android',
    subtitle: 'Google Play / APK',
    href: 'https://play.google.com/store/apps/details?id=com.happproxy',
    icon: Smartphone,
    badge: 'v2.x • Xray Core',
  },
  {
    name: 'iOS / iPadOS',
    subtitle: 'App Store',
    href: 'https://apps.apple.com/app/happ-proxy-utility/id6504287215',
    icon: Smartphone,
    badge: 'iOS 15+ • Native',
  },
  {
    name: 'Windows',
    subtitle: 'Desktop x64',
    href: 'https://github.com/Happ-proxy/happ-desktop/releases/latest',
    icon: Laptop,
    badge: 'Win 10 / 11 • TUN',
  },
  {
    name: 'macOS',
    subtitle: 'Apple Silicon & Intel',
    href: 'https://apps.apple.com/app/happ-proxy-utility/id6504287215',
    icon: Laptop,
    badge: 'macOS 12+ • Universal',
  },
];

export function LandingPage() {
  const { lang, toggleLang, t } = useI18n();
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

  return (
    <div className="relative min-h-screen bg-[#05070A] text-slate-100">
      {/* 1. Floating Glass Navbar */}
      <header className="fixed inset-x-0 top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="glass-card mx-auto flex max-w-6xl items-center justify-between rounded-2xl px-4 py-2.5 shadow-xl shadow-black/50 sm:px-5">
          <a href="#" className="shrink-0">
            <BrandLogo size="sm" />
          </a>

          <nav className="hidden items-center gap-6 lg:flex">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-xs font-medium tracking-wide text-slate-300 transition hover:text-[#00E5FF]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {/* Language Switcher */}
            <button
              type="button"
              onClick={toggleLang}
              aria-label="Toggle language"
              className="font-mono-tech inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-xs font-medium text-slate-200 transition hover:border-[#00E5FF]/40 hover:text-white"
            >
              <Globe className="h-3.5 w-3.5 text-[#00E5FF]" />
              <span>{lang.toUpperCase()}</span>
            </button>

            {hasProfileSession && (
              <Link
                to="/profile"
                className="hidden items-center gap-1.5 rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-3.5 py-2 text-xs font-semibold text-[#10B981] transition hover:bg-[#10B981]/20 sm:inline-flex"
              >
                <User className="h-3.5 w-3.5" />
                <span>{t.nav.profile}</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setActivateModalOpen(true)}
              className="hidden cursor-pointer items-center gap-1.5 rounded-xl bg-[#00E5FF] px-3.5 py-2 text-xs font-semibold text-[#05070A] shadow-[0_0_24px_-6px_rgba(0,229,255,0.65)] transition hover:bg-[#33ecff] sm:inline-flex"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{t.nav.activate}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Menu"
              className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] p-2 text-slate-200 transition hover:border-[#00E5FF]/40 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="glass-card mx-auto mt-2 max-w-6xl rounded-2xl p-4 shadow-2xl shadow-black/70 lg:hidden"
            >
              <div className="flex flex-col space-y-1">
                {navLinks.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/5 hover:text-[#00E5FF]"
                  >
                    {item.label}
                  </a>
                ))}
              </div>
              <div className="mt-3 grid gap-2 border-t border-white/8 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setActivateModalOpen(true);
                  }}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-4 py-2.5 text-xs font-semibold text-[#05070A]"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{t.nav.activate}</span>
                </button>
                {hasProfileSession && (
                  <Link
                    to="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-2.5 text-xs font-semibold text-[#10B981]"
                  >
                    <User className="h-4 w-4" />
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
                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-slate-200"
                  >
                    <Download className="h-4 w-4 text-[#00E5FF]" />
                    <span>{t.nav.installApp}</span>
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* 2. Hero Section */}
      <section className="relative overflow-hidden pt-28 pb-20 sm:pt-36 sm:pb-28">
        <AuroraBackground />

        <div className="relative mx-auto max-w-6xl px-4 text-center sm:px-6 lg:px-8">
          {/* Live Pulsing Pill Badge */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="mb-7 inline-flex max-w-full items-center gap-2.5 rounded-full border border-[#00E5FF]/25 bg-[#0C1118]/85 px-4 py-1.5 shadow-[0_0_30px_-10px_rgba(0,229,255,0.45)] backdrop-blur-md"
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
            </span>
            <span className="font-mono-tech truncate text-[10px] font-semibold tracking-[0.14em] text-slate-200 sm:text-xs">
              {activeServers > 0
                ? t.hero.badgeActive(activeServers)
                : t.hero.badgeFallback}
            </span>
          </motion.div>

          {/* Massive Metallic Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.06 }}
            className="font-display text-metallic mx-auto max-w-4xl text-4xl font-bold tracking-tight sm:text-6xl lg:text-7xl lg:leading-[1.06]"
          >
            {t.hero.headlineLine1}
            <br />
            <span className="bg-gradient-to-r from-white via-[#a5f3fc] to-[#00E5FF] bg-clip-text text-transparent">
              {t.hero.headlineLine2}
            </span>
          </motion.h1>

          {/* Subheadline */}
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.12 }}
            className="mx-auto mt-6 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-lg"
          >
            {t.hero.subheadline}
          </motion.p>

          {/* Dual CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.18 }}
            className="mt-9 flex flex-col items-center justify-center gap-3.5 sm:flex-row"
          >
            <a
              href="#pricing"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-7 py-3.5 text-sm font-semibold text-[#05070A] shadow-[0_0_36px_-6px_rgba(0,229,255,0.65)] transition hover:bg-[#33ecff] hover:shadow-[0_0_42px_-4px_rgba(0,229,255,0.85)] sm:w-auto"
            >
              <span>{t.hero.ctaPrimary}</span>
              <ArrowRight className="h-4 w-4" />
            </a>

            <button
              type="button"
              onClick={() => setActivateModalOpen(true)}
              className="glass-card glass-card-hover inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-sm font-semibold text-white sm:w-auto"
            >
              <KeyRound className="h-4 w-4 text-[#00E5FF]" />
              <span>{t.hero.ctaSecondary}</span>
            </button>
          </motion.div>

          {/* Live Country Chips if active nodes exist */}
          {stats && stats.countries.length > 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.25 }}
              className="mt-8 flex flex-wrap items-center justify-center gap-2"
            >
              {stats.countries.slice(0, 8).map((c) => (
                <span
                  key={c.country_code}
                  className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border border-white/8 bg-[#0C1118]/80 px-3 py-1 text-[11px] text-slate-300"
                >
                  <span>{c.flag}</span>
                  <span>{c.country_name}</span>
                  <span className="text-[#10B981]">{c.min_ping_ms}ms</span>
                </span>
              ))}
            </motion.div>
          )}

          {/* Live Telemetry Strip */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.28 }}
            className="glass-card mx-auto mt-12 grid max-w-4xl grid-cols-2 divide-y divide-white/8 rounded-2xl sm:grid-cols-4 sm:divide-x sm:divide-y-0"
          >
            <div className="p-4 sm:p-5">
              <div className="font-mono-tech text-xl font-bold text-white sm:text-2xl">
                {activeServers > 0 ? activeServers : '20+'}
              </div>
              <div className="mt-1 text-xs text-slate-400">{t.hero.metricNodes}</div>
            </div>
            <div className="p-4 sm:p-5">
              <div className="font-mono-tech text-xl font-bold text-[#10B981] sm:text-2xl">
                {avgPing ? `${avgPing} ms` : '~190 ms'}
              </div>
              <div className="mt-1 text-xs text-slate-400">{t.hero.metricPing}</div>
            </div>
            <div className="p-4 sm:p-5">
              <div className="font-mono-tech text-xl font-bold text-[#00E5FF] sm:text-2xl">
                {t.hero.metricRotationVal}
              </div>
              <div className="mt-1 text-xs text-slate-400">{t.hero.metricRotation}</div>
            </div>
            <div className="p-4 sm:p-5">
              <div className="font-mono-tech text-xl font-bold text-white sm:text-2xl">
                {t.hero.metricVerifyVal}
              </div>
              <div className="mt-1 text-xs text-slate-400">{t.hero.metricVerify}</div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Verified Platforms Strip */}
      <div className="border-y border-white/6 bg-[#080C12]/75 py-5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <span className="font-mono-tech shrink-0 text-[10px] font-semibold tracking-[0.2em] text-slate-500">
            {t.platformsStrip.label}
          </span>
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            {VERIFIED_PLATFORMS.map((platform) => (
              <span
                key={platform}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                <span>{platform}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Bento Grid — TACTICAL CAPABILITIES */}
      <section id="capabilities" className="relative py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <div className="font-mono-tech mb-3 inline-flex items-center gap-2 rounded-full border border-[#00E5FF]/25 bg-[#00E5FF]/10 px-3.5 py-1 text-[11px] font-semibold tracking-[0.18em] text-[#00E5FF]">
              <Cpu className="h-3.5 w-3.5" />
              {t.capabilities.eyebrow}
            </div>
            <h2 className="font-display text-metallic text-3xl font-bold tracking-tight sm:text-4xl">
              {t.capabilities.title}
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-400 sm:text-base">
              {t.capabilities.subtitle}
            </p>
          </div>

          <div className="mt-14 grid gap-4 md:grid-cols-6">
            {/* Card 1: Wide (span 4) — VLESS REALITY + Finalmask */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              className="glass-card glass-card-hover relative overflow-hidden rounded-2xl p-6 md:col-span-4"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono-tech rounded-md border border-[#00E5FF]/25 bg-[#00E5FF]/10 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[#00E5FF]">
                  {t.capabilities.cards.reality.tag}
                </span>
                <ShieldCheck className="h-5 w-5 text-[#00E5FF]/80" />
              </div>
              <h3 className="font-display mt-4 text-xl font-bold text-white">
                {t.capabilities.cards.reality.title}
              </h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">
                {t.capabilities.cards.reality.desc}
              </p>

              {/* Technical SVG Packet Fragmentation Schematic */}
              <div className="mt-6 rounded-xl border border-white/6 bg-[#05070A]/80 p-3.5">
                <svg viewBox="0 0 520 68" className="h-14 w-full" aria-hidden="true">
                  <line x1="12" y1="34" x2="508" y2="34" stroke="rgba(148,163,184,0.16)" strokeDasharray="4 4" />
                  <rect x="14" y="18" width="96" height="32" rx="6" fill="rgba(0,229,255,0.12)" stroke="#00E5FF" strokeWidth="1" />
                  <text x="62" y="38" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontFamily="JetBrains Mono">ClientHello</text>
                  <path d="M116 34 L146 34" stroke="#00E5FF" strokeWidth="1.5" />
                  {[152, 198, 244, 290].map((x, idx) => (
                    <g key={x}>
                      <rect x={x} y="21" width="38" height="26" rx="5" fill="rgba(16,185,129,0.14)" stroke="#10B981" strokeWidth="1" />
                      <text x={x + 19} y="38" textAnchor="middle" fill="#6ee7b7" fontSize="9" fontFamily="JetBrains Mono">{12 + idx * 2}B</text>
                    </g>
                  ))}
                  <path d="M334 34 L368 34" stroke="#10B981" strokeWidth="1.5" />
                  <rect x="374" y="16" width="132" height="36" rx="6" fill="rgba(0,229,255,0.09)" stroke="rgba(0,229,255,0.45)" strokeWidth="1" />
                  <text x="440" y="32" textAnchor="middle" fill="#00E5FF" fontSize="9.5" fontFamily="JetBrains Mono">TSPU BYPASSED</text>
                  <text x="440" y="45" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontFamily="JetBrains Mono">REALITY TLS 1.3</text>
                </svg>
              </div>
            </motion.div>

            {/* Card 2: Narrow (span 2) — Guaranteed Gemini */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ delay: 0.05 }}
              className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-6 md:col-span-2"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech rounded-md border border-[#10B981]/25 bg-[#10B981]/10 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[#10B981]">
                    {t.capabilities.cards.gemini.tag}
                  </span>
                  <Sparkles className="h-5 w-5 text-[#10B981]" />
                </div>
                <h3 className="font-display mt-4 text-xl font-bold text-white">
                  {t.capabilities.cards.gemini.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  {t.capabilities.cards.gemini.desc}
                </p>
              </div>
              <div className="font-mono-tech mt-5 flex items-center justify-between rounded-xl border border-[#10B981]/20 bg-[#10B981]/[0.06] px-3.5 py-2.5 text-[11px]">
                <span className="text-slate-300">gemini.google.com</span>
                <span className="font-bold text-[#10B981]">200 OK</span>
              </div>
            </motion.div>

            {/* Card 3: Span 2 — Smart Russian Split-Tunneling */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ delay: 0.08 }}
              className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-6 md:col-span-2"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-slate-300">
                    {t.capabilities.cards.split.tag}
                  </span>
                  <Split className="h-5 w-5 text-[#00E5FF]" />
                </div>
                <h3 className="font-display mt-4 text-lg font-bold text-white">
                  {t.capabilities.cards.split.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  {t.capabilities.cards.split.desc}
                </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {['Сбер', 'Т-Банк', 'ВТБ', 'Ozon', 'WB', 'Госуслуги'].map((b) => (
                  <span
                    key={b}
                    className="rounded-md border border-white/8 bg-[#05070A] px-2 py-0.5 text-[11px] text-slate-300"
                  >
                    {b}
                  </span>
                ))}
              </div>
            </motion.div>

            {/* Card 4: Span 2 — Hourly Auto-Rotation */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ delay: 0.12 }}
              className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-6 md:col-span-2"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech rounded-md border border-[#00E5FF]/25 bg-[#00E5FF]/10 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[#00E5FF]">
                    {t.capabilities.cards.rotation.tag}
                  </span>
                  <RefreshCw className="h-5 w-5 text-[#00E5FF]" />
                </div>
                <h3 className="font-display mt-4 text-lg font-bold text-white">
                  {t.capabilities.cards.rotation.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  {t.capabilities.cards.rotation.desc}
                </p>
              </div>
              <div className="font-mono-tech mt-4 flex items-center gap-2 text-[11px] text-[#00E5FF]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#00E5FF]" />
                <span>profile-update-interval: 1h</span>
              </div>
            </motion.div>

            {/* Card 5: Span 2 — Encrypted Happ Integration */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ delay: 0.16 }}
              className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-6 md:col-span-2"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech rounded-md border border-[#10B981]/25 bg-[#10B981]/10 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[#10B981]">
                    {t.capabilities.cards.happ.tag}
                  </span>
                  <Lock className="h-5 w-5 text-[#10B981]" />
                </div>
                <h3 className="font-display mt-4 text-lg font-bold text-white">
                  {t.capabilities.cards.happ.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  {t.capabilities.cards.happ.desc}
                </p>
              </div>
              <div className="font-mono-tech mt-4 truncate rounded-lg border border-white/8 bg-[#05070A] px-2.5 py-1.5 text-[11px] text-slate-400">
                happ://crypt5/•••••••
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 4. INSIDE THE ENGINE (No Video — 2 Sleek Interactive Frames) */}
      <EngineShowcase activeServers={activeServers} avgPing={avgPing} />

      {/* 5. PRICING — TRANSPARENT ACCESS */}
      <section id="pricing" className="relative py-20 sm:py-28">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <div className="font-mono-tech mb-3 inline-flex items-center gap-2 rounded-full border border-[#00E5FF]/25 bg-[#00E5FF]/10 px-3.5 py-1 text-[11px] font-semibold tracking-[0.18em] text-[#00E5FF]">
              {t.pricing.eyebrow}
            </div>
            <h2 className="font-display text-metallic text-3xl font-bold tracking-tight sm:text-4xl">
              {t.pricing.title}
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-400 sm:text-base">
              {t.pricing.subtitle}
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {/* 1 Month Plan */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              className="glass-card glass-card-hover flex flex-col justify-between rounded-3xl p-7 sm:p-8"
            >
              <div>
                <div className="font-display text-lg font-semibold text-white">
                  {t.pricing.plan1m.name}
                </div>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
                    {t.pricing.plan1m.price}
                  </span>
                  <span className="font-mono-tech text-xs text-slate-400">
                    {t.pricing.plan1m.period}
                  </span>
                </div>
                <p className="mt-3 text-sm text-slate-400">{t.pricing.plan1m.desc}</p>

                <ul className="mt-7 space-y-3 border-t border-white/8 pt-6">
                  {t.pricing.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5 text-sm text-slate-200">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => openCheckout('1m')}
                className="mt-8 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-5 py-3.5 text-sm font-semibold text-white transition hover:border-[#00E5FF]/50 hover:bg-[#00E5FF]/15"
              >
                <span>{t.pricing.buyBtn}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </motion.div>

            {/* 3 Months Plan (Highlighted) */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ delay: 0.08 }}
              className="glass-card relative flex flex-col justify-between rounded-3xl border border-[#00E5FF]/45 p-7 shadow-[0_0_60px_-20px_rgba(0,229,255,0.4)] sm:p-8"
            >
              <div className="font-mono-tech absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full border border-[#00E5FF]/50 bg-[#05070A] px-4 py-1 text-[10px] font-bold tracking-[0.16em] whitespace-nowrap text-[#00E5FF] shadow-[0_0_24px_-4px_rgba(0,229,255,0.65)]">
                {t.pricing.bestValue}
              </div>

              <div>
                <div className="font-display text-lg font-semibold text-white">
                  {t.pricing.plan3m.name}
                </div>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
                    {t.pricing.plan3m.price}
                  </span>
                  <span className="font-mono-tech text-xs text-slate-400">
                    {t.pricing.plan3m.period}
                  </span>
                </div>
                <p className="mt-3 text-sm text-slate-300">{t.pricing.plan3m.desc}</p>

                <ul className="mt-7 space-y-3 border-t border-white/10 pt-6">
                  {t.pricing.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5 text-sm text-slate-100">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#00E5FF]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => openCheckout('3m')}
                className="mt-8 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-5 py-3.5 text-sm font-semibold text-[#05070A] shadow-[0_0_32px_-4px_rgba(0,229,255,0.65)] transition hover:bg-[#33ecff]"
              >
                <span>{t.pricing.buyBtn}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </motion.div>
          </div>

          <p className="mx-auto mt-6 max-w-2xl text-center text-xs leading-relaxed text-slate-500">
            {t.pricing.fairUseFootnote}
          </p>
        </div>
      </section>

      {/* 6. INSTANT ACTIVATION PORTAL */}
      <section id="activate" className="relative py-16 sm:py-24">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="glass-card relative overflow-hidden rounded-3xl border border-[#00E5FF]/25 p-6 shadow-2xl shadow-black/70 sm:p-10">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#00E5FF]/12 blur-3xl"
            />
            <div className="relative">
              <div className="font-mono-tech mb-2.5 inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] text-[#00E5FF]">
                <KeyRound className="h-3.5 w-3.5" />
                {t.activation.eyebrow}
              </div>
              <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
                {t.activation.title}
              </h2>
              <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-slate-400">
                {t.activation.subtitle}
              </p>

              <div className="mt-6">
                <ActivationForm />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. CROSS-PLATFORM HAPP DEPLOYMENT */}
      <section id="apps" className="relative py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <div className="font-mono-tech mb-3 inline-flex items-center gap-2 rounded-full border border-[#00E5FF]/25 bg-[#00E5FF]/10 px-3.5 py-1 text-[11px] font-semibold tracking-[0.18em] text-[#00E5FF]">
              {t.apps.eyebrow}
            </div>
            <h2 className="font-display text-metallic text-3xl font-bold tracking-tight sm:text-4xl">
              {t.apps.title}
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-400 sm:text-base">
              {t.apps.subtitle}
            </p>
          </div>

          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HAPP_APPS.map((app) => {
              const Icon = app.icon;
              return (
                <a
                  key={app.name}
                  href={app.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="glass-card glass-card-hover group flex flex-col justify-between rounded-2xl p-5"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-[#00E5FF] transition group-hover:border-[#00E5FF]/40 group-hover:bg-[#00E5FF]/10">
                        <Icon className="h-5 w-5" />
                      </div>
                      <ExternalLink className="h-4 w-4 text-slate-500 transition group-hover:text-[#00E5FF]" />
                    </div>
                    <h3 className="font-display mt-4 text-lg font-bold text-white">
                      {app.name}
                    </h3>
                    <p className="text-xs text-slate-400">{app.subtitle}</p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-white/8 pt-3">
                    <span className="font-mono-tech text-[10px] text-slate-500">{app.badge}</span>
                    <span className="text-xs font-semibold text-[#00E5FF]">
                      {t.apps.download}
                    </span>
                  </div>
                </a>
              );
            })}
          </div>

          {/* 3-Step Visual Deployment Guide */}
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {t.apps.steps.map((step) => (
              <div
                key={step.num}
                className="glass-card rounded-2xl p-5"
              >
                <span className="font-mono-tech inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#00E5FF]/30 bg-[#00E5FF]/10 text-xs font-bold text-[#00E5FF]">
                  {step.num}
                </span>
                <h4 className="font-display mt-3.5 text-base font-semibold text-white">
                  {step.title}
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. FAQ ACCORDION */}
      <section id="faq" className="relative py-20 sm:py-24">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <div className="font-mono-tech mb-3 inline-flex items-center gap-2 rounded-full border border-[#00E5FF]/25 bg-[#00E5FF]/10 px-3.5 py-1 text-[11px] font-semibold tracking-[0.18em] text-[#00E5FF]">
              {t.faq.eyebrow}
            </div>
            <h2 className="font-display text-metallic text-3xl font-bold tracking-tight sm:text-4xl">
              {t.faq.title}
            </h2>
          </div>

          <div className="mt-10 space-y-3">
            {t.faq.items.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="glass-card overflow-hidden rounded-2xl"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left"
                  >
                    <span className="font-display text-sm font-semibold text-white sm:text-base">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#00E5FF] transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden"
                      >
                        <div className="border-t border-white/6 px-5 pt-3 pb-4 text-sm leading-relaxed text-slate-400">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/8 bg-[#05070A] py-12">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-4 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex flex-col items-center gap-2 sm:items-start">
            <BrandLogo size="sm" />
            <p className="text-xs text-slate-500">{t.footer.tagline}</p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-slate-400">
            <button
              type="button"
              onClick={() => setActivateModalOpen(true)}
              className="cursor-pointer transition hover:text-[#00E5FF]"
            >
              {t.footer.activateLink}
            </button>
            <Link to="/profile" className="transition hover:text-[#00E5FF]">
              {t.footer.profileLink}
            </Link>
            <a href="#pricing" className="transition hover:text-[#00E5FF]">
              {t.nav.pricing}
            </a>
            <span className="text-slate-600">{t.footer.rights}</span>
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
