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
import { AuroraBackground } from '../components/AuroraBackground';
import { BrandLogo } from '../components/BrandLogo';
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

  // Live Support Chat state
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

  // 1-second precision countdown ticker synced with server_now
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000) + clockOffsetSec);
    }, 1000);
    return () => window.clearInterval(id);
  }, [clockOffsetSec]);

  // Poll chat every 4 seconds once profile is loaded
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
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#05070A] px-4">
        <BrandLogo size="lg" showWordmark={false} />
        <div className="mt-5 flex items-center gap-2 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-[#00E5FF]" />
          <span>{t.profile.loading}</span>
        </div>
      </div>
    );
  }

  const remainingSec = Math.max(0, profile.user.expires_at - nowSec);
  const isExpired = remainingSec <= 0;
  const isBanned = profile.is_banned;
  const countdown = splitRemaining(remainingSec);

  // Subtle subscription duration progress bar (relative to 30d/90d baseline)
  const totalPlanSec =
    profile.user.plan_type === '3m' ? 7776000 : 2592000;
  const progressPct = isExpired || isBanned
    ? 0
    : Math.min(100, Math.max(3, Math.round((remainingSec / totalPlanSec) * 100)));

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
    <div className="relative min-h-screen bg-[#05070A] pb-16 text-slate-100">
      <AuroraBackground />

      {/* 1. Top Status Bar */}
      <header className="glass-nav sticky top-0 z-30 border-x-0 border-t-0">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link to="/" className="shrink-0">
              <BrandLogo size="sm" />
            </Link>
            <span className="hidden h-5 w-px bg-white/10 sm:inline-block" />
            <div className="hidden items-center gap-2 sm:flex">
              <span
                dir="ltr"
                className="font-mono-tech rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-slate-200"
              >
                {profile.user.id}
              </span>
              <span className="rounded-lg border border-[#00E5FF]/30 bg-[#00E5FF]/12 px-2.5 py-1 text-xs font-semibold text-[#00E5FF]">
                {t.profile.planNames[profile.user.plan_type]}
              </span>
              {isBanned ? (
                <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-300">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {t.profile.statusBanned}
                </span>
              ) : isExpired ? (
                <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {t.profile.statusExpired}
                </span>
              ) : (
                <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/35 bg-[#10B981]/15 px-2.5 py-1 text-[11px] font-bold text-[#10B981]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#10B981]" />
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
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-3 py-2 text-xs font-semibold text-[#00E5FF] transition hover:bg-[#00E5FF]/20"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.profile.installApp}</span>
              </button>
            )}

            <LanguageSwitcher compact />

            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-white/25 hover:text-white"
            >
              <ArrowLeft className={`h-3.5 w-3.5 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
              <span className="hidden sm:inline">{t.profile.backHome}</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/12 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.profile.logout}</span>
            </button>
          </div>
        </div>

        {/* Mobile Identity Bar */}
        <div className="flex flex-wrap items-center gap-2 border-t border-white/6 px-4 py-2 sm:hidden">
          <span
            dir="ltr"
            className="font-mono-tech rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-300"
          >
            {profile.user.id}
          </span>
          <span className="rounded-md border border-[#00E5FF]/25 bg-[#00E5FF]/10 px-2 py-0.5 text-[11px] font-medium text-[#00E5FF]">
            {t.profile.planNames[profile.user.plan_type]}
          </span>
          {isBanned ? (
            <span className="font-mono-tech rounded-md border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">
              {t.profile.statusBanned}
            </span>
          ) : isExpired ? (
            <span className="font-mono-tech rounded-md border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">
              {t.profile.statusExpired}
            </span>
          ) : (
            <span className="font-mono-tech rounded-md border border-[#10B981]/35 bg-[#10B981]/15 px-2 py-0.5 text-[10px] font-bold text-[#10B981]">
              {t.profile.statusActive}
            </span>
          )}
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl space-y-6 px-4 pt-7 sm:px-6 lg:px-8">
        {/* Ban Alert Banner */}
        {isBanned && (
          <div className="flex items-start gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/12 p-4 text-sm text-rose-200">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <div className="font-semibold text-rose-100">{t.profile.bannedNotice}</div>
              {profile.ban_reason && (
                <p className="mt-1 text-xs text-rose-300">{profile.ban_reason}</p>
              )}
            </div>
          </div>
        )}

        {/* 2. Live Precision Countdown Hero Card */}
        <section className="card-featured relative overflow-hidden rounded-3xl p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="flex-1">
              <div className="font-mono-tech inline-flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-[#00E5FF]">
                <Clock className="h-4 w-4" />
                <span>{t.profile.countdownTitle}</span>
              </div>

              <div dir="ltr" className="mt-4 grid max-w-lg grid-cols-4 gap-2.5 sm:gap-4">
                {[
                  { val: pad2(countdown.days), label: t.profile.days },
                  { val: pad2(countdown.hours), label: t.profile.hours },
                  { val: pad2(countdown.minutes), label: t.profile.minutes },
                  { val: pad2(countdown.seconds), label: t.profile.seconds },
                ].map((unit) => (
                  <div
                    key={unit.label}
                    className="rounded-2xl border border-white/10 bg-[#05070A]/90 px-3 py-3 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] sm:px-4 sm:py-4"
                  >
                    <div
                      className={`font-mono-tech text-2xl font-bold tracking-wider sm:text-4xl ${
                        isExpired || isBanned ? 'text-rose-400' : 'text-metallic'
                      }`}
                    >
                      {unit.val}
                    </div>
                    <div className="font-mono-tech mt-1 text-[10px] tracking-[0.12em] text-slate-500">
                      {unit.label}
                    </div>
                  </div>
                ))}
              </div>

              {/* Clean Subscription Health Progress Bar */}
              <div className="mt-5 max-w-lg">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isExpired || isBanned
                        ? 'bg-rose-500'
                        : 'bg-gradient-to-r from-[#00E5FF] to-[#10B981]'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:w-72 lg:grid-cols-1">
              <div className="rounded-2xl border border-white/10 bg-[#05070A]/85 p-4">
                <div className="text-[11px] text-slate-400">{t.profile.expiresAt}</div>
                <div className="font-mono-tech mt-1 text-sm font-semibold text-white">
                  {expiryFormatted}
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#05070A]/85 p-4">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>{t.profile.activeNodes}</span>
                  <Server className="h-3.5 w-3.5 text-[#10B981]" />
                </div>
                <div dir="ltr" className="font-mono-tech mt-1 text-lg font-bold text-[#10B981]">
                  {profile.active_servers}
                </div>
              </div>
            </div>
          </div>

          {/* Renewal Prompt if Expired */}
          {isExpired && !isBanned && (
            <div className="mt-6 rounded-2xl border border-rose-500/35 bg-rose-500/[0.08] p-4 sm:p-5">
              <p className="text-sm text-rose-100">{t.profile.expiredNotice}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a
                  href={ggsel1m}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#10B981]/40 bg-[#10B981]/15 px-4 py-2.5 text-xs font-semibold text-[#6ee7b7] transition hover:bg-[#10B981]/25"
                >
                  <span>{t.profile.renew1m}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href={ggsel3m}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-arctic inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold"
                >
                  <span>{t.profile.renew3m}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          )}
        </section>

        {/* Bottom 2-Column Layout: Happ Vault + Live Support Chat */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* 3. Happ Connection Vault Card */}
          <section className="glass-card flex flex-col justify-between rounded-3xl p-6 lg:col-span-6">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00E5FF]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    {t.profile.vaultTitle}
                  </h2>
                  <p className="text-xs text-slate-400">{t.profile.vaultSubtitle}</p>
                </div>
              </div>

              {/* Encrypted URL Preview */}
              <div
                dir="ltr"
                className="font-mono-tech mt-5 truncate rounded-xl border border-white/10 bg-[#05070A] px-4 py-3 text-xs text-[#00E5FF]"
              >
                {profile.encrypted_happ_url}
              </div>

              {/* Action Buttons */}
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <a
                  href={profile.encrypted_happ_url}
                  className="btn-arctic inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold"
                >
                  <Zap className="h-4 w-4" />
                  <span>{t.profile.addDirectBtn}</span>
                </a>

                <button
                  type="button"
                  onClick={handleCopyHapp}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-4 py-3 text-xs font-semibold text-white transition hover:border-[#00E5FF]/45 hover:bg-white/[0.08]"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-[#10B981]" />
                      <span className="text-[#10B981]">{t.profile.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 text-[#00E5FF]" />
                      <span>{t.profile.copyHappBtn}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Toggleable QR Code */}
              <button
                type="button"
                onClick={() => setShowQr((v) => !v)}
                className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#05070A]/80 px-4 py-2.5 text-xs font-medium text-slate-300 transition hover:border-[#00E5FF]/35 hover:text-white"
              >
                <QrCode className="h-4 w-4 text-[#00E5FF]" />
                <span>{showQr ? t.profile.hideQrBtn : t.profile.showQrBtn}</span>
              </button>

              {showQr && (
                <div className="mt-4 flex flex-col items-center rounded-2xl border border-white/10 bg-[#05070A] p-5">
                  <div className="rounded-2xl bg-white p-3.5 shadow-lg">
                    <QRCodeSVG
                      value={profile.encrypted_happ_url}
                      size={184}
                      level="M"
                      bgColor="#FFFFFF"
                      fgColor="#05070A"
                    />
                  </div>
                  <p className="mt-3 text-center text-xs text-slate-400">
                    {t.profile.qrHint}
                  </p>
                </div>
              )}
            </div>

            {/* MANDATORY FAIR-USE DEVICE NOTICE */}
            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-[#00E5FF]/22 bg-[#00E5FF]/[0.05] p-4">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#00E5FF]" />
              <div>
                <div className="text-xs font-semibold text-white">
                  {t.profile.fairUseTitle}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  {t.profile.fairUseBody}
                </p>
              </div>
            </div>
          </section>

          {/* 4. Live Support Chat Panel */}
          <section className="glass-card flex h-[520px] flex-col overflow-hidden rounded-3xl lg:col-span-6">
            <div className="flex items-center justify-between border-b border-white/8 bg-[#070B12] px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 text-[#10B981]">
                  <MessageSquare className="h-4 w-4" />
                  <span className="absolute -top-0.5 -end-0.5 h-2.5 w-2.5 rounded-full bg-[#10B981] ring-2 ring-[#070B12]" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    {t.profile.chatTitle}
                  </h2>
                  <p className="text-[11px] text-slate-400">{t.profile.chatSubtitle}</p>
                </div>
              </div>
            </div>

            {/* Messages Thread */}
            <div
              ref={chatScrollRef}
              className="flex-1 space-y-3 overflow-y-auto px-5 py-4"
            >
              {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-slate-500">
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
                      <div className="mb-1 flex items-center gap-2 text-[10px] text-slate-500">
                        <span>{isUser ? t.profile.chatYou : t.profile.chatAdmin}</span>
                        <span className="font-mono-tech">{timeStr}</span>
                      </div>
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words ${
                          isUser
                            ? 'rounded-ee-md border border-[#00E5FF]/35 bg-[#00E5FF]/15 text-white'
                            : 'rounded-es-md border border-white/10 bg-[#05070A] text-slate-200'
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
              className="border-t border-white/8 bg-[#070B12] p-3.5"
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
                  className="flex-1 rounded-xl border border-white/10 bg-[#05070A] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#00E5FF]/55 focus:outline-none disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={sendingChat || !chatInput.trim() || isBanned}
                  className="btn-arctic inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {sendingChat ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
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
