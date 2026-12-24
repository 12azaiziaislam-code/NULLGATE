import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { adminApi, type AdminUser } from '../../lib/adminApi';
import type { ChatMessage } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { useAdminT } from '../../lib/locales/adminDict';

function formatRemaining(expiresAt: number, nowSec: number, expiredLabel: string): string {
  const diff = expiresAt - nowSec;
  if (diff <= 0) return expiredLabel;
  const d = Math.floor(diff / 86400);
  const h = Math.floor((diff % 86400) / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const s = diff % 60;
  if (d > 0) return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AdminUsersPage() {
  const { refreshCounts } = useOutletContext<{ refreshCounts: () => void }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { localeTag, dir } = useI18n();
  const a = useAdminT();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [clockOffset, setClockOffset] = useState(0);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const [search, setSearch] = useState(searchParams.get('focus') || '');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'expired' | 'banned'>('all');
  const [toast, setToast] = useState<string | null>(null);

  // Slide-over Live 1-on-1 Chat Drawer
  const [chatUser, setChatUser] = useState<AdminUser | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const chatBoxRef = useRef<HTMLDivElement | null>(null);
  const prevChatLenRef = useRef(0);

  // Precision Duration Modal
  const [durationUser, setDurationUser] = useState<AdminUser | null>(null);
  const [durMode, setDurMode] = useState<'add' | 'subtract' | 'set_from_now'>('add');
  const [durDays, setDurDays] = useState(0);
  const [durHours, setDurHours] = useState(0);
  const [durMinutes, setDurMinutes] = useState(30);
  const [durSaving, setDurSaving] = useState(false);

  // Ban Modal
  const [banUser, setBanUser] = useState<AdminUser | null>(null);
  const [banReason, setBanReason] = useState('');
  const [banSaving, setBanSaving] = useState(false);

  // Delete Modal
  const [deleteUser, setDeleteUser] = useState<AdminUser | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);

  const formatDateTime = useCallback(
    (ts: number | null): string => {
      if (!ts) return '—';
      return new Intl.DateTimeFormat(localeTag, {
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ts * 1000));
    },
    [localeTag]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const loadUsers = useCallback(async () => {
    try {
      const data = await adminApi.getUsers();
      setUsers(data.users);
      const localNow = Math.floor(Date.now() / 1000);
      setClockOffset(data.server_now - localNow);
      setNowSec(data.server_now);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    const focusId = searchParams.get('focus');
    const wantChat = searchParams.get('chat') === '1';
    if (focusId && users.length > 0 && wantChat) {
      const target = users.find((u) => u.id === focusId);
      if (target) {
        setChatUser(target);
        setSearchParams({ focus: focusId }, { replace: true });
      }
    }
  }, [searchParams, users, setSearchParams]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000) + clockOffset);
    }, 1000);
    return () => window.clearInterval(id);
  }, [clockOffset]);

  const fetchChatFor = useCallback(
    async (userId: string, showSpinner = false) => {
      if (showSpinner) setChatLoading(true);
      try {
        const res = await adminApi.getChatThread(userId);
        setChatMessages(res.messages);
        setUsers((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, unread_count: 0 } : u))
        );
        refreshCounts();
      } finally {
        if (showSpinner) setChatLoading(false);
      }
    },
    [refreshCounts]
  );

  useEffect(() => {
    if (!chatUser) return;
    prevChatLenRef.current = 0;
    fetchChatFor(chatUser.id, true);
    const id = window.setInterval(() => fetchChatFor(chatUser.id, false), 3000);
    return () => window.clearInterval(id);
  }, [chatUser, fetchChatFor]);

  useEffect(() => {
    if (chatMessages.length > prevChatLenRef.current && chatBoxRef.current) {
      chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight;
    }
    prevChatLenRef.current = chatMessages.length;
  }, [chatMessages]);

  const handleSendAdminChat = async (e: FormEvent) => {
    e.preventDefault();
    if (!chatUser || !chatInput.trim() || sendingChat) return;
    setSendingChat(true);
    try {
      const res = await adminApi.sendChatReply(chatUser.id, chatInput.trim());
      setChatMessages((prev) => [...prev, res.message]);
      setChatInput('');
    } finally {
      setSendingChat(false);
    }
  };

  const previewNewExpiry = useMemo(() => {
    if (!durationUser) return null;
    const delta =
      Math.max(0, durDays) * 86400 +
      Math.max(0, durHours) * 3600 +
      Math.max(0, durMinutes) * 60;
    if (durMode === 'add') return Math.max(nowSec, durationUser.expires_at) + delta;
    if (durMode === 'subtract') return Math.max(0, durationUser.expires_at - delta);
    return nowSec + delta;
  }, [durationUser, durMode, durDays, durHours, durMinutes, nowSec]);

  const handleSaveDuration = async () => {
    if (!durationUser || durSaving) return;
    setDurSaving(true);
    try {
      await adminApi.updateDuration(durationUser.id, {
        mode: durMode,
        days: durDays,
        hours: durHours,
        minutes: durMinutes,
      });
      await loadUsers();
      refreshCounts();
      showToast(`${durationUser.id} ✓`);
      setDurationUser(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error');
    } finally {
      setDurSaving(false);
    }
  };

  const handleQuickRenew = async (plan: '1m' | '3m') => {
    if (!durationUser || durSaving) return;
    setDurSaving(true);
    try {
      await adminApi.updateDuration(durationUser.id, { quick_plan: plan });
      await loadUsers();
      refreshCounts();
      showToast(`${durationUser.id} (+${plan === '1m' ? '30d' : '90d'}) ✓`);
      setDurationUser(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error');
    } finally {
      setDurSaving(false);
    }
  };

  const handleConfirmBan = async () => {
    if (!banUser || banSaving) return;
    setBanSaving(true);
    const nextBanned = banUser.is_banned !== 1;
    try {
      await adminApi.banUser(banUser.id, nextBanned, nextBanned ? banReason : undefined);
      await loadUsers();
      refreshCounts();
      showToast(`${banUser.id} ✓`);
      setBanUser(null);
      setBanReason('');
    } finally {
      setBanSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteUser || deleteSaving) return;
    setDeleteSaving(true);
    try {
      await adminApi.deleteUser(deleteUser.id);
      if (chatUser?.id === deleteUser.id) setChatUser(null);
      await loadUsers();
      refreshCounts();
      showToast(`${deleteUser.id} ✓`);
      setDeleteUser(null);
    } finally {
      setDeleteSaving(false);
    }
  };

  const kpis = useMemo(() => {
    let active = 0;
    let expired = 0;
    let banned = 0;
    let unread = 0;
    for (const u of users) {
      if (u.is_banned === 1) banned++;
      else if (u.expires_at <= nowSec) expired++;
      else active++;
      unread += u.unread_count;
    }
    return { total: users.length, active, expired, banned, unread };
  }, [users, nowSec]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const liveStatus = u.is_banned === 1 ? 'banned' : u.expires_at <= nowSec ? 'expired' : 'active';
      if (statusFilter !== 'all' && liveStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        u.id.toLowerCase().includes(q) ||
        (u.bound_code || '').toLowerCase().includes(q) ||
        (u.code_batch_label || '').toLowerCase().includes(q)
      );
    });
  }, [users, search, statusFilter, nowSec]);

  const kpiCards = [
    {
      label: a.users.kpiTotal,
      value: kpis.total,
      icon: Users,
      accent: 'text-white',
      iconBg: 'border-white/12 bg-white/[0.05] text-slate-200',
      topBar: 'from-white/30 to-transparent',
    },
    {
      label: a.users.kpiActive,
      value: kpis.active,
      icon: CheckCircle2,
      accent: 'text-[#10B981]',
      iconBg: 'border-[#10B981]/30 bg-[#10B981]/12 text-[#10B981]',
      topBar: 'from-[#10B981]/60 to-transparent',
    },
    {
      label: a.users.kpiExpired,
      value: kpis.expired,
      icon: Clock,
      accent: 'text-amber-300',
      iconBg: 'border-amber-400/30 bg-amber-400/12 text-amber-300',
      topBar: 'from-amber-400/60 to-transparent',
    },
    {
      label: a.users.kpiBanned,
      value: kpis.banned,
      icon: ShieldAlert,
      accent: 'text-rose-400',
      iconBg: 'border-rose-500/30 bg-rose-500/12 text-rose-400',
      topBar: 'from-rose-500/60 to-transparent',
    },
    {
      label: a.users.kpiUnread,
      value: kpis.unread,
      icon: MessageSquare,
      accent: 'text-[#00E5FF]',
      iconBg: 'border-[#00E5FF]/30 bg-[#00E5FF]/12 text-[#00E5FF]',
      topBar: 'from-[#00E5FF]/70 to-transparent',
    },
  ];

  const statusTabs = [
    { id: 'all', label: a.common.all },
    { id: 'active', label: a.common.active },
    { id: 'expired', label: a.common.expired },
    { id: 'banned', label: a.common.banned },
  ] as const;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-metallic text-2xl font-bold sm:text-3xl">
            {a.users.title}
          </h1>
          <p className="mt-1 text-xs text-slate-400 sm:text-sm">{a.users.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            loadUsers();
            refreshCounts();
          }}
          className="glass-card glass-card-hover inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-slate-200"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#00E5FF]" />
          <span>{a.common.refresh}</span>
        </button>
      </div>

      {toast && (
        <div className="rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 px-4 py-2.5 text-xs font-semibold text-[#6ee7b7]">
          {toast}
        </div>
      )}

      {/* Elevated KPI Strip with Icon Badges & Top Rim Accents */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="glass-card relative overflow-hidden rounded-2xl p-4 sm:p-5"
            >
              <div
                aria-hidden="true"
                className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${card.topBar}`}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[11px] font-medium text-slate-400">
                  {card.label}
                </span>
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${card.iconBg}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div
                dir="ltr"
                className={`font-mono-tech mt-3 text-3xl font-bold tracking-tight ${card.accent}`}
              >
                {card.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Unified Search & Segmented Filter Control Bar */}
      <div className="glass-card flex flex-col gap-3 rounded-2xl p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={a.users.searchPlaceholder}
            className="font-mono-tech w-full rounded-xl border border-white/10 bg-[#05070A] py-2.5 ps-10 pe-4 text-xs text-white placeholder:text-slate-500 focus:border-[#00E5FF]/55 focus:outline-none"
          />
        </div>

        <div className="inline-flex flex-wrap gap-1 rounded-xl border border-white/8 bg-[#05070A] p-1">
          {statusTabs.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusFilter(st.id)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === st.id
                  ? 'bg-[#00E5FF]/15 text-[#00E5FF] shadow-[inset_0_0_0_1px_rgba(0,229,255,0.35)]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Smart Users Table or Crafted Empty State */}
      <div className="glass-card overflow-hidden rounded-2xl">
        {loading ? (
          <div className="py-16 text-center">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#00E5FF]" />
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#00E5FF]/25 bg-[#00E5FF]/10 text-[#00E5FF] shadow-[0_0_32px_-8px_rgba(0,229,255,0.45)]">
              <Users className="h-7 w-7" />
            </div>
            <h3 className="font-display mt-4 text-lg font-bold text-white">
              {a.users.emptyTitle}
            </h3>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
              {a.users.emptyDesc}
            </p>
            <Link
              to="/admin/codes"
              className="btn-arctic mt-5 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{a.users.emptyCta}</span>
              <ArrowRight className={`h-3.5 w-3.5 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-start text-xs">
              <thead>
                <tr className="border-b border-white/8 bg-[#060910] font-mono-tech text-[10px] tracking-wider text-slate-500 uppercase">
                  <th className="px-4 py-3.5 text-start">{a.users.colUser}</th>
                  <th className="px-4 py-3.5 text-start">{a.users.colBoundCode}</th>
                  <th className="px-4 py-3.5 text-start">{a.users.colPlan}</th>
                  <th className="px-4 py-3.5 text-start">{a.users.colRemaining}</th>
                  <th className="px-4 py-3.5 text-start">{a.users.colStatus}</th>
                  <th className="px-4 py-3.5 text-start">{a.users.colLastSync}</th>
                  <th className="px-4 py-3.5 text-end">{a.users.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {filteredUsers.map((u) => {
                  const liveStatus =
                    u.is_banned === 1 ? 'banned' : u.expires_at <= nowSec ? 'expired' : 'active';
                  return (
                    <tr key={u.id} className="transition hover:bg-white/[0.03]">
                      <td className="px-4 py-3.5">
                        <div dir="ltr" className="font-mono-tech font-bold text-white">
                          {u.id}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          {a.users.joined}: {formatDateTime(u.created_at)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {u.bound_code ? (
                          <div>
                            <span
                              dir="ltr"
                              className="font-mono-tech inline-block rounded-md border border-[#00E5FF]/30 bg-[#00E5FF]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#00E5FF]"
                            >
                              {u.bound_code}
                            </span>
                            {u.code_batch_label && (
                              <div className="mt-1 text-[10px] text-slate-500">
                                {u.code_batch_label}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-mono-tech rounded-md bg-white/[0.07] px-2.5 py-1 text-[11px] font-semibold uppercase text-slate-200">
                          {u.plan_type}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div
                          dir="ltr"
                          className={`font-mono-tech font-bold ${
                            liveStatus === 'active' ? 'text-white' : 'text-rose-400'
                          }`}
                        >
                          {formatRemaining(u.expires_at, nowSec, a.common.expired)}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          {a.users.until} {formatDateTime(u.expires_at)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {liveStatus === 'active' && (
                          <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/35 bg-[#10B981]/12 px-2.5 py-0.5 text-[10px] font-bold text-[#10B981]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                            {a.common.active}
                          </span>
                        )}
                        {liveStatus === 'expired' && (
                          <span className="font-mono-tech inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                            {a.common.expired}
                          </span>
                        )}
                        {liveStatus === 'banned' && (
                          <span className="font-mono-tech inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold text-rose-300">
                            <ShieldAlert className="h-3 w-3" /> {a.common.banned}
                          </span>
                        )}
                      </td>
                      <td className="font-mono-tech px-4 py-3.5 text-[11px] text-slate-400">
                        {formatDateTime(u.last_sub_fetch_at)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setChatUser(u)}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                              u.unread_count > 0
                                ? 'border-rose-500/45 bg-rose-500/15 text-rose-200'
                                : 'border-white/10 bg-white/[0.04] text-slate-200 hover:border-[#00E5FF]/45 hover:text-[#00E5FF]'
                            }`}
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>{a.users.btnChat}</span>
                            {u.unread_count > 0 && (
                              <span className="font-mono-tech ms-0.5 rounded-full bg-rose-500 px-1.5 text-[9px] font-bold text-white">
                                {u.unread_count}
                              </span>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setDurationUser(u);
                              setDurMode('add');
                              setDurDays(0);
                              setDurHours(0);
                              setDurMinutes(30);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-[#00E5FF]/45 hover:text-[#00E5FF]"
                          >
                            <Clock className="h-3.5 w-3.5" />
                            <span>{a.users.btnTime}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setBanUser(u);
                              setBanReason(u.ban_reason || '');
                            }}
                            title={u.is_banned === 1 ? a.users.btnUnban : a.users.btnBan}
                            className={`inline-flex cursor-pointer items-center rounded-lg border p-1.5 transition ${
                              u.is_banned === 1
                                ? 'border-[#10B981]/35 bg-[#10B981]/12 text-[#10B981]'
                                : 'border-white/10 bg-white/[0.04] text-amber-300 hover:border-amber-400/45'
                            }`}
                          >
                            {u.is_banned === 1 ? (
                              <ShieldCheck className="h-3.5 w-3.5" />
                            ) : (
                              <Ban className="h-3.5 w-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteUser(u)}
                            title={a.common.delete}
                            className="inline-flex cursor-pointer items-center rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-rose-400 transition hover:border-rose-500/50 hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 1-on-1 Live Chat Slide-over Drawer */}
      {chatUser && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
          onClick={() => setChatUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col border-s border-white/10 bg-[#070B12] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/8 px-5 py-4">
              <div>
                <div className="font-display text-sm font-bold text-white">
                  {a.users.chatHeader} • <span dir="ltr" className="font-mono-tech text-[#00E5FF]">{chatUser.id}</span>
                </div>
                <div className="font-mono-tech text-[11px] text-slate-400">
                  {chatUser.bound_code ? `${chatUser.bound_code} • ` : ''}{a.users.chatPolls}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChatUser(null)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div ref={chatBoxRef} className="flex-1 space-y-3 overflow-y-auto p-5">
              {chatLoading ? (
                <div className="flex h-full items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-[#00E5FF]" />
                </div>
              ) : chatMessages.length === 0 ? (
                <p className="py-12 text-center text-xs text-slate-500">
                  {a.users.chatEmpty}
                </p>
              ) : (
                chatMessages.map((m) => {
                  const isAdmin = m.sender === 'admin';
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}
                    >
                      <span className="font-mono-tech mb-1 text-[10px] text-slate-500">
                        {isAdmin ? a.users.chatAdmin : chatUser.id} • {formatDateTime(m.created_at)}
                      </span>
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed break-words ${
                          isAdmin
                            ? 'rounded-ee-sm border border-[#00E5FF]/35 bg-[#00E5FF]/15 text-white'
                            : 'rounded-es-sm border border-white/10 bg-[#0D131D] text-slate-200'
                        }`}
                      >
                        {m.message}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleSendAdminChat}
              className="flex items-center gap-2 border-t border-white/8 bg-[#05080E] p-3.5"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={a.users.chatPlaceholder}
                className="flex-1 rounded-xl border border-white/10 bg-[#0A0F18] px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-[#00E5FF]/55 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatInput.trim()}
                className="btn-arctic inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-50"
              >
                {sendingChat ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>{a.common.send}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Precision Subscription Time Editor Modal */}
      {durationUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setDurationUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="card-featured w-full max-w-md rounded-2xl p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/8 pb-4">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  {a.users.timeTitle}
                </h3>
                <p dir="ltr" className="font-mono-tech text-xs text-[#00E5FF]">
                  {durationUser.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDurationUser(null)}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              <div className="font-mono-tech mb-2 text-[10px] tracking-wider text-slate-400 uppercase">
                {a.users.quickRenew}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={durSaving}
                  onClick={() => handleQuickRenew('1m')}
                  className="cursor-pointer rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 px-3 py-2.5 text-xs font-semibold text-[#6ee7b7] transition hover:bg-[#10B981]/20"
                >
                  {a.users.renew1m}
                </button>
                <button
                  type="button"
                  disabled={durSaving}
                  onClick={() => handleQuickRenew('3m')}
                  className="cursor-pointer rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-3 py-2.5 text-xs font-semibold text-[#00E5FF] transition hover:bg-[#00E5FF]/20"
                >
                  {a.users.renew3m}
                </button>
              </div>
            </div>

            <div className="mt-5 border-t border-white/8 pt-4">
              <div className="font-mono-tech mb-2 text-[10px] tracking-wider text-slate-400 uppercase">
                {a.users.exactAdjust}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'add', label: a.users.modeAdd },
                    { id: 'subtract', label: a.users.modeSubtract },
                    { id: 'set_from_now', label: a.users.modeSet },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDurMode(m.id)}
                    className={`cursor-pointer rounded-lg py-2 text-xs font-semibold transition ${
                      durMode === m.id
                        ? 'border border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                        : 'border border-white/8 bg-[#05070A] text-slate-400'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2.5">
                {[
                  { label: a.common.days, val: durDays, set: setDurDays },
                  { label: a.common.hours, val: durHours, set: setDurHours },
                  { label: a.common.minutes, val: durMinutes, set: setDurMinutes },
                ].map((f) => (
                  <div key={f.label}>
                    <label className="font-mono-tech mb-1 block text-[10px] text-slate-400">
                      {f.label}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={3650}
                      value={f.val}
                      onChange={(e) => f.set(Math.max(0, Number(e.target.value) || 0))}
                      className="font-mono-tech w-full rounded-xl border border-white/10 bg-[#05070A] px-3 py-2 text-sm text-white focus:border-[#00E5FF]/55 focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              {previewNewExpiry !== null && (
                <div className="font-mono-tech mt-4 rounded-xl border border-white/8 bg-[#05070A] px-3.5 py-2.5 text-[11px] text-slate-300">
                  {a.users.newExpiry}:{' '}
                  <span className="font-bold text-[#00E5FF]">
                    {new Intl.DateTimeFormat(localeTag, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(new Date(previewNewExpiry * 1000))}
                  </span>
                </div>
              )}

              <button
                type="button"
                disabled={durSaving}
                onClick={handleSaveDuration}
                className="btn-arctic mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-50"
              >
                {durSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{a.users.applyDuration}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ban / Unban Modal */}
      {banUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setBanUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-card w-full max-w-sm rounded-2xl p-6 shadow-2xl"
          >
            <h3 className="font-display text-base font-bold text-white">
              {banUser.is_banned === 1 ? a.users.unbanTitle : a.users.banTitle}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              {banUser.is_banned === 1 ? a.users.unbanDesc : a.users.banDesc}
            </p>
            {banUser.is_banned !== 1 && (
              <input
                type="text"
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder={a.users.banReasonPlaceholder}
                className="mt-4 w-full rounded-xl border border-white/10 bg-[#05070A] px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-rose-500/50 focus:outline-none"
              />
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBanUser(null)}
                className="cursor-pointer rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300"
              >
                {a.common.cancel}
              </button>
              <button
                type="button"
                disabled={banSaving}
                onClick={handleConfirmBan}
                className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold ${
                  banUser.is_banned === 1
                    ? 'bg-[#10B981] text-[#05070A]'
                    : 'bg-rose-500 text-white'
                }`}
              >
                {banUser.is_banned === 1 ? a.users.confirmUnban : a.users.confirmBan}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {deleteUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setDeleteUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-card w-full max-w-sm rounded-2xl border border-rose-500/35 p-6 shadow-2xl"
          >
            <h3 className="font-display text-base font-bold text-rose-200">
              {a.users.deleteTitle}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              <span dir="ltr" className="font-mono-tech text-white">{deleteUser.id}</span> — {a.users.deleteDesc}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteUser(null)}
                className="cursor-pointer rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300"
              >
                {a.common.cancel}
              </button>
              <button
                type="button"
                disabled={deleteSaving}
                onClick={handleConfirmDelete}
                className="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                {a.users.confirmDelete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
