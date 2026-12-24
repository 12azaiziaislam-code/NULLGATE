import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Info,
  Loader2,
  LogOut,
  MessageSquare,
  QrCode,
  Send,
  Server,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { CountryFlag } from '../components/CountryFlag';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import {
  fetchProfile,
  fetchProfileChat,
  fetchPublicStats,
  logoutUser,
  sendProfileChatMessage,
  type ChatMessage,
  type ProfileResponse,
  type PublicStatsResponse,
} from '../lib/api';
import { useI18n } from '../lib/i18n';
import { usePwaInstall } from '../lib/pwa';

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function splitRemaining(totalSec: number) {
  const clamped = Math.max(0, Math.floor(totalSec));
  const days = Math.floor(clamped / 86400);
  const hours = Math.floor((clamped % 86400) / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  return { days, hours, minutes, seconds };
}

export function ProfilePage() {
  const { dir, localeTag, t } = useI18n();
  const { canInstall, promptInstall } = usePwaInstall();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [stats, setStats] = useState<PublicStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [clockOffsetSec, setClockOffsetSec] = useState(0);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(0);

  const loadProfileData = useCallback(async () => {
    const res = await fetchProfile();
    if (!res.ok || !res.data) {
      navigate('/#activate', { replace: true });
      return;
    }
    const localNow = Math.floor(Date.now() / 1000);
    setClockOffsetSec(res.data.server_now - localNow);
    setNowSec(res.data.server_now);
    setProfile(res.data);
    setLoading(false);
  }, [navigate]);

  const loadChat = useCallback(async () => {
    try {
      const list = await fetchProfileChat();
      setMessages(list);
    } catch {
      // silent retry on next poll
    }
  }, []);

  useEffect(() => {
    loadProfileData();
    fetchPublicStats()
      .then(setStats)
      .catch(() => {});
  }, [loadProfileData]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000) + clockOffsetSec);
    }, 1000);
    return () => window.clearInterval(id);
  }, [clockOffsetSec]);

  useEffect(() => {
    if (!profile) return;
    loadChat();
    const id = window.setInterval(loadChat, 4000);
    return () => window.clearInterval(id);
  }, [profile, loadChat]);

  useEffect(() => {
    if (messages.length > prevMsgCountRef.current && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
    prevMsgCountRef.current = messages.length;
  }, [messages]);

  const handleCopyHapp = async () => {
    if (!profile) return;
    const text = profile.encrypted_happ_url;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const handleSendChat = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || sendingChat) return;

    setSendingChat(true);
    setChatError(null);
    try {
      const created = await sendProfileChatMessage(trimmed);
      setMessages((prev) => [...prev, created]);
      setChatInput('');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to send');
    } finally {
      setSendingChat(false);
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    navigate('/', { replace: true });
  };

  if (loading || !profile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0B1120] px-4">
        <BrandLogo size="lg" showWordmark={false} />
        <div className="mt-5 flex items-center gap-2 text-xs text-slate-300">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-200" />
          <span className="font-mono-tech">{t.profile.loading}</span>
        </div>
      </div>
    );
  }

  const remainingSec = Math.max(0, profile.user.expires_at - nowSec);
  const isExpired = remainingSec <= 0;
  const isBanned = profile.is_banned;
  const countdown = splitRemaining(remainingSec);

  const totalPlanSec = profile.user.plan_type === '3m' ? 7776000 : 2592000;
  const progressPct =
    isExpired || isBanned
      ? 0
      : Math.min(100, Math.max(2, Math.round((remainingSec / totalPlanSec) * 100)));

  const expiryFormatted = new Intl.DateTimeFormat(localeTag, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(profile.user.expires_at * 1000));

  const ggsel1m = stats?.ggsel_url_1m || 'https://ggsel.net/';
  const ggsel3m = stats?.ggsel_url_3m || 'https://ggsel.net/';

  return (
    <div className="relative min-h-screen bg-[#0B1120] pb-20 text-zinc-100">
      {/* Subtle atmospheric top horizon light + dot veil */}
      <div
        aria-hidden="true"
        className="ambient-horizon pointer-events-none fixed inset-x-0 top-0 h-[400px]"
      />
      <div
        aria-hidden="true"
        className="dot-matrix pointer-events-none fixed inset-x-0 top-0 h-[360px] opacity-30"
        style={{
          maskImage: 'linear-gradient(to bottom, black 0%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 0%, transparent 100%)',
        }}
      />

      {/* Flush Full-Width Studio Header */}
      <header className="studio-header sticky top-0 z-30">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3.5">
            <Link to="/" className="shrink-0">
              <BrandLogo size="sm" />
            </Link>
            <span className="hidden h-4 w-px bg-white/10 sm:inline-block" />
            <div className="hidden items-center gap-2 sm:flex">
              <span
                dir="ltr"
                className="font-mono-tech rounded-md border border-slate-400/16 bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-200"
              >
                {profile.user.id}
              </span>
              <span className="rounded-md border border-slate-400/16 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-200">
                {t.profile.planNames[profile.user.plan_type]}
              </span>
              {isBanned ? (
                <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[10px] font-semibold text-rose-300">
                  <ShieldAlert className="h-3 w-3" />
                  {t.profile.statusBanned}
                </span>
              ) : isExpired ? (
                <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[10px] font-semibold text-amber-300">
                  <AlertTriangle className="h-3 w-3" />
                  {t.profile.statusExpired}
                </span>
              ) : (
                <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-md border border-[#10B981]/25 bg-[#10B981]/10 px-2.5 py-1 text-[10px] font-semibold text-[#10B981]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                  {t.profile.statusActive}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canInstall && (
              <button
                type="button"
                onClick={promptInstall}
                className="btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium"
              >
                <Download className="h-3.5 w-3.5 text-slate-200" />
                <span className="hidden sm:inline">{t.profile.installApp}</span>
              </button>
            )}

            <LanguageSwitcher compact />

            <Link
              to="/"
              className="btn-secondary inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium"
            >
              <ArrowLeft className={`h-3.5 w-3.5 text-slate-300 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
              <span className="hidden sm:inline">{t.profile.backHome}</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-rose-500/35 hover:bg-rose-500/10 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.profile.logout}</span>
            </button>
          </div>
        </div>

        {/* Mobile Identity Strip */}
        <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] px-4 py-2 sm:hidden">
          <span
            dir="ltr"
            className="font-mono-tech rounded border border-slate-400/16 bg-white/[0.03] px-2 py-0.5 text-[11px] text-slate-200"
          >
            {profile.user.id}
          </span>
          <span className="rounded border border-slate-400/16 bg-white/[0.03] px-2 py-0.5 text-[11px] text-slate-200">
            {t.profile.planNames[profile.user.plan_type]}
          </span>
          {isBanned ? (
            <span className="font-mono-tech rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
              {t.profile.statusBanned}
            </span>
          ) : isExpired ? (
            <span className="font-mono-tech rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
              {t.profile.statusExpired}
            </span>
          ) : (
            <span className="font-mono-tech rounded border border-[#10B981]/25 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-semibold text-[#10B981]">
              {t.profile.statusActive}
            </span>
          )}
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl space-y-6 px-4 pt-8 sm:px-6 lg:px-8">
        {/* Ban Alert Banner */}
        {isBanned && (
          <div className="flex items-start gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <div>
              <div className="font-semibold text-rose-100">{t.profile.bannedNotice}</div>
              {profile.ban_reason && (
                <p className="mt-1 text-xs text-rose-300">{profile.ban_reason}</p>
              )}
            </div>
          </div>
        )}

        {/* Architectural Subscription Countdown Frame */}
        <section className="relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[#121C33]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
          />

          <div className="grid divide-y divide-white/[0.07] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            {/* Left: Precision Clock */}
            <div className="p-6 sm:p-8 lg:col-span-8">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono-tech inline-flex items-center gap-2 text-[11px] font-medium tracking-[0.14em] text-slate-300 uppercase">
                  <Clock className="h-3.5 w-3.5 text-[#06D6F2]" />
                  <span>{t.profile.countdownTitle}</span>
                </span>
                <span dir="ltr" className="font-mono-tech text-[11px] text-slate-400">
                  {progressPct}%
                </span>
              </div>

              <div
                dir="ltr"
                className="mt-5 grid grid-cols-4 gap-px overflow-hidden rounded-xl border border-slate-400/16 bg-white/[0.07]"
              >
                {[
                  { val: pad2(countdown.days), label: t.profile.days },
                  { val: pad2(countdown.hours), label: t.profile.hours },
                  { val: pad2(countdown.minutes), label: t.profile.minutes },
                  { val: pad2(countdown.seconds), label: t.profile.seconds },
                ].map((unit) => (
                  <div key={unit.label} className="bg-[#0B1120] px-3 py-4 text-center sm:py-5">
                    <div
                      className={`font-mono-tech text-2xl font-semibold tracking-tight sm:text-4xl ${
                        isExpired || isBanned ? 'text-rose-400' : 'text-white'
                      }`}
                    >
                      {unit.val}
                    </div>
                    <div className="font-mono-tech mt-1.5 text-[10px] tracking-[0.14em] text-slate-400 uppercase">
                      {unit.label}
                    </div>
                  </div>
                ))}
              </div>

              {/* Razor-thin Health Track */}
              <div className="mt-5 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isExpired || isBanned ? 'bg-rose-500' : 'bg-[#06D6F2]'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Right: Metadata Cells */}
            <div className="grid grid-cols-2 divide-x divide-white/[0.07] lg:col-span-4 lg:grid-cols-1 lg:divide-x-0 lg:divide-y">
              <div className="flex flex-col justify-center p-6">
                <div className="font-mono-tech text-[10px] tracking-[0.14em] text-slate-400 uppercase">
                  {t.profile.expiresAt}
                </div>
                <div className="font-mono-tech mt-2 text-sm font-semibold text-white">
                  {expiryFormatted}
                </div>
              </div>
              <div className="flex flex-col justify-center p-6">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-[10px] tracking-[0.14em] text-slate-400 uppercase">
                    {t.profile.activeNodes}
                  </span>
                  <Server className="h-3.5 w-3.5 text-[#10B981]" />
                </div>
                <div dir="ltr" className="font-mono-tech mt-2 text-2xl font-semibold text-[#10B981]">
                  {profile.active_servers}
                </div>
                {stats && stats.countries.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {stats.countries.slice(0, 6).map((c) => (
                      <CountryFlag
                        key={c.country_code}
                        code={c.country_code}
                        name={`${c.country_name} (${c.min_ping_ms}ms)`}
                        size="xs"
                      />
                    ))}
                    {stats.countries.length > 6 && (
                      <span dir="ltr" className="font-mono-tech text-[10px] text-slate-300">
                        +{stats.countries.length - 6}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Renewal Prompt if Expired */}
          {isExpired && !isBanned && (
            <div className="border-t border-rose-500/25 bg-rose-500/[0.06] px-6 py-5 sm:px-8">
              <p className="text-xs leading-relaxed text-rose-100 sm:text-sm">
                {t.profile.expiredNotice}
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <a
                  href={ggsel1m}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium"
                >
                  <span>{t.profile.renew1m}</span>
                  <ExternalLink className="h-3.5 w-3.5 text-slate-300" />
                </a>
                <a
                  href={ggsel3m}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  <span>{t.profile.renew3m}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          )}
        </section>

        {/* Bottom 2-Column Workspace: Happ Vault + Live Support Chat */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Happ Connection Vault */}
          <section className="flex flex-col justify-between rounded-2xl border border-slate-400/16 bg-[#121C33] p-6 sm:p-7 lg:col-span-6">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.03] text-[#06D6F2]">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    {t.profile.vaultTitle}
                  </h2>
                  <p className="text-xs text-slate-300">{t.profile.vaultSubtitle}</p>
                </div>
              </div>

              {/* Encrypted URL Preview */}
              <div
                dir="ltr"
                className="font-mono-tech mt-5 truncate rounded-lg border border-slate-400/16 bg-[#0B1120] px-3.5 py-3 text-xs text-zinc-200"
              >
                {profile.encrypted_happ_url}
              </div>

              {/* Action Buttons */}
              <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
                <a
                  href={profile.encrypted_happ_url}
                  className="btn-primary inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold"
                >
                  <Zap className="h-3.5 w-3.5" />
                  <span>{t.profile.addDirectBtn}</span>
                </a>

                <button
                  type="button"
                  onClick={handleCopyHapp}
                  className="btn-secondary inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-medium"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#10B981]" />
                      <span className="text-[#10B981]">{t.profile.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-slate-300" />
                      <span>{t.profile.copyHappBtn}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Toggleable QR Code */}
              <button
                type="button"
                onClick={() => setShowQr((v) => !v)}
                className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-400/15 bg-[#0B1120] px-4 py-2.5 text-xs font-medium text-slate-200 transition hover:border-white/20 hover:text-white"
              >
                <QrCode className="h-3.5 w-3.5 text-slate-300" />
                <span>{showQr ? t.profile.hideQrBtn : t.profile.showQrBtn}</span>
              </button>

              {showQr && (
                <div className="mt-4 flex flex-col items-center rounded-xl border border-slate-400/16 bg-[#0B1120] p-5">
                  <div className="rounded-xl bg-white p-3">
                    <QRCodeSVG
                      value={profile.encrypted_happ_url}
                      size={180}
                      level="M"
                      bgColor="#FFFFFF"
                      fgColor="#0B1120"
                    />
                  </div>
                  <p className="mt-3 text-center text-xs text-slate-300">
                    {t.profile.qrHint}
                  </p>
                </div>
              )}
            </div>

            {/* Mandatory Fair-Use Device Notice */}
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-slate-400/15 bg-[#0B1120] p-4">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
              <div>
                <div className="text-xs font-semibold text-zinc-200">
                  {t.profile.fairUseTitle}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  {t.profile.fairUseBody}
                </p>
              </div>
            </div>
          </section>

          {/* Live Support Chat Panel */}
          <section className="flex h-[540px] flex-col overflow-hidden rounded-2xl border border-slate-400/16 bg-[#121C33] lg:col-span-6">
            <div className="flex items-center justify-between border-b border-slate-400/15 bg-[#17233D] px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.03] text-zinc-200">
                  <MessageSquare className="h-4 w-4" />
                  <span className="absolute -top-0.5 -end-0.5 h-2 w-2 rounded-full bg-[#10B981] ring-2 ring-[#17233D]" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-semibold text-white">
                    {t.profile.chatTitle}
                  </h2>
                  <p className="text-[11px] text-slate-300">{t.profile.chatSubtitle}</p>
                </div>
              </div>
            </div>

            {/* Messages Thread */}
            <div
              ref={chatScrollRef}
              className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4"
            >
              {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-400/16 bg-white/[0.03] text-slate-400">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <p className="mt-3 max-w-xs text-xs leading-relaxed text-slate-400">
                    {t.profile.chatEmpty}
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.sender === 'user';
                  const timeStr = new Intl.DateTimeFormat(localeTag, {
                    hour: '2-digit',
                    minute: '2-digit',
                  }).format(new Date(msg.created_at * 1000));

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div className="mb-1 flex items-center gap-2 text-[10px] text-slate-400">
                        <span className={isUser ? '' : 'text-[#06D6F2]'}>
                          {isUser ? t.profile.chatYou : t.profile.chatAdmin}
                        </span>
                        <span className="font-mono-tech">{timeStr}</span>
                      </div>
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words ${
                          isUser
                            ? 'rounded-ee-sm border border-white/[0.12] bg-[#141923] text-white'
                            : 'rounded-es-sm border border-slate-400/15 bg-[#0B1120] text-zinc-200'
                        }`}
                      >
                        {msg.message}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Chat Input */}
            <form
              onSubmit={handleSendChat}
              className="border-t border-slate-400/15 bg-[#17233D] p-3.5"
            >
              {chatError && (
                <p className="mb-2 text-xs text-rose-400">{chatError}</p>
              )}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={t.profile.chatPlaceholder}
                  disabled={sendingChat || isBanned}
                  maxLength={2000}
                  className="flex-1 rounded-lg border border-white/[0.09] bg-[#0B1120] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/25 focus:outline-none disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={sendingChat || !chatInput.trim() || isBanned}
                  className="btn-primary inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {sendingChat ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">{t.profile.chatSend}</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
