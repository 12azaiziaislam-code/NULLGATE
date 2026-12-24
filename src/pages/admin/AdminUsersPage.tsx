import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  Ban,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { adminApi, type AdminUser } from '../../lib/adminApi';
import type { ChatMessage } from '../../lib/api';

function formatRemaining(expiresAt: number, nowSec: number): string {
  const diff = expiresAt - nowSec;
  if (diff <= 0) return 'Expired';
  const d = Math.floor(diff / 86400);
  const h = Math.floor((diff % 86400) / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const s = diff % 60;
  if (d > 0) return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDateTime(ts: number | null): string {
  if (!ts) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts * 1000));
}

export function AdminUsersPage() {
  const { refreshCounts } = useOutletContext<{ refreshCounts: () => void }>();
  const [searchParams, setSearchParams] = useSearchParams();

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

  // Delete Confirmation Modal
  const [deleteUser, setDeleteUser] = useState<AdminUser | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);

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

  // Auto-open chat drawer if navigated from /admin/codes with ?focus=usr_xxx&chat=1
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

  // 1-second live countdown ticker
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000) + clockOffset);
    }, 1000);
    return () => window.clearInterval(id);
  }, [clockOffset]);

  // Poll chat drawer every 3s when open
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
      showToast(`Updated duration for ${durationUser.id}`);
      setDurationUser(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update duration');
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
      showToast(`Renewed ${durationUser.id} (+${plan === '1m' ? '30d' : '90d'})`);
      setDurationUser(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Renewal failed');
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
      showToast(nextBanned ? `Suspended ${banUser.id}` : `Unbanned ${banUser.id}`);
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
      showToast(`Deleted user ${deleteUser.id}`);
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Users & Live Support</h1>
          <p className="text-xs text-slate-400">
            Manage accounts, permanent code bindings, minute-precision expiry, and 1-on-1 user chats.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            loadUsers();
            refreshCounts();
          }}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-[#0A0E15] px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:border-[#00E5FF]/40 hover:text-white"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#00E5FF]" />
          <span>Refresh</span>
        </button>
      </div>

      {toast && (
        <div className="rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 px-4 py-2.5 text-xs font-medium text-[#6ee7b7]">
          {toast}
        </div>
      )}

      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: 'Total Users', value: kpis.total, accent: 'text-white' },
          { label: 'Active Subs', value: kpis.active, accent: 'text-[#10B981]' },
          { label: 'Expired', value: kpis.expired, accent: 'text-amber-400' },
          { label: 'Banned', value: kpis.banned, accent: 'text-rose-400' },
          { label: 'Unread Tickets', value: kpis.unread, accent: 'text-[#00E5FF]' },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-white/8 bg-[#090D14] p-4"
          >
            <div className="font-mono-tech text-[10px] tracking-wider text-slate-500 uppercase">
              {card.label}
            </div>
            <div className={`font-mono-tech mt-1.5 text-2xl font-bold ${card.accent}`}>
              {card.value}
            </div>
          </div>
        ))}
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by User ID (usr_...) or Bound Code..."
            className="font-mono-tech w-full rounded-xl border border-white/10 bg-[#090D14] py-2.5 pr-4 pl-10 text-xs text-white placeholder:text-slate-500 focus:border-[#00E5FF]/50 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['all', 'active', 'expired', 'banned'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${
                statusFilter === st
                  ? 'border border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'border border-white/8 bg-[#090D14] text-slate-400 hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Smart Users Table */}
      <div className="overflow-hidden rounded-2xl border border-white/8 bg-[#090D14]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead>
              <tr className="border-b border-white/8 bg-[#06090F] font-mono-tech text-[10px] tracking-wider text-slate-500 uppercase">
                <th className="px-4 py-3">User ID</th>
                <th className="px-4 py-3">Bound Code (Admin)</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Remaining Time</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last Happ Sync</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#00E5FF]" />
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    No users match your filter.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const liveStatus =
                    u.is_banned === 1 ? 'banned' : u.expires_at <= nowSec ? 'expired' : 'active';
                  return (
                    <tr key={u.id} className="transition hover:bg-white/[0.025]">
                      <td className="px-4 py-3.5">
                        <div className="font-mono-tech font-semibold text-white">{u.id}</div>
                        <div className="text-[10px] text-slate-500">
                          Joined {formatDateTime(u.created_at)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {u.bound_code ? (
                          <div>
                            <span className="font-mono-tech rounded border border-[#00E5FF]/25 bg-[#00E5FF]/10 px-2 py-0.5 text-[11px] font-semibold text-[#00E5FF]">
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
                        <span className="font-mono-tech rounded bg-white/[0.06] px-2 py-0.5 text-[11px] uppercase text-slate-200">
                          {u.plan_type}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div
                          className={`font-mono-tech font-semibold ${
                            liveStatus === 'active' ? 'text-white' : 'text-rose-400'
                          }`}
                        >
                          {formatRemaining(u.expires_at, nowSec)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Until {formatDateTime(u.expires_at)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {liveStatus === 'active' && (
                          <span className="font-mono-tech inline-flex items-center gap-1 rounded-full border border-[#10B981]/30 bg-[#10B981]/12 px-2.5 py-0.5 text-[10px] font-bold text-[#10B981]">
                            <CheckCircle2 className="h-3 w-3" /> ACTIVE
                          </span>
                        )}
                        {liveStatus === 'expired' && (
                          <span className="font-mono-tech inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/12 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                            EXPIRED
                          </span>
                        )}
                        {liveStatus === 'banned' && (
                          <span className="font-mono-tech inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold text-rose-300">
                            <ShieldAlert className="h-3 w-3" /> BANNED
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
                            className={`relative inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                              u.unread_count > 0
                                ? 'border-rose-500/45 bg-rose-500/15 text-rose-200'
                                : 'border-white/10 bg-white/[0.04] text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]'
                            }`}
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>Chat</span>
                            {u.unread_count > 0 && (
                              <span className="font-mono-tech ml-0.5 rounded-full bg-rose-500 px-1.5 text-[9px] font-bold text-white">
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
                            title="Edit subscription time"
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
                          >
                            <Clock className="h-3.5 w-3.5" />
                            <span>Time</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setBanUser(u);
                              setBanReason(u.ban_reason || '');
                            }}
                            title={u.is_banned === 1 ? 'Unban user' : 'Ban user'}
                            className={`inline-flex cursor-pointer items-center rounded-lg border p-1.5 transition ${
                              u.is_banned === 1
                                ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]'
                                : 'border-white/10 bg-white/[0.04] text-amber-300 hover:border-amber-400/40'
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
                            title="Delete user permanently"
                            className="inline-flex cursor-pointer items-center rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-rose-400 transition hover:border-rose-500/50 hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 1-on-1 Live Chat Slide-over Drawer */}
      {chatUser && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
          onClick={() => setChatUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#070B12] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/8 px-5 py-4">
              <div>
                <div className="font-mono-tech text-sm font-bold text-white">
                  Chat • {chatUser.id}
                </div>
                <div className="font-mono-tech text-[11px] text-slate-400">
                  {chatUser.bound_code ? `Code: ${chatUser.bound_code}` : 'Direct Support'} • Polls 3s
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
                  No messages with {chatUser.id} yet. Send a proactive message below.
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
                        {isAdmin ? 'Admin' : chatUser.id} • {formatDateTime(m.created_at)}
                      </span>
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed break-words ${
                          isAdmin
                            ? 'rounded-br-sm border border-[#00E5FF]/35 bg-[#00E5FF]/15 text-white'
                            : 'rounded-bl-sm border border-white/10 bg-[#0D131D] text-slate-200'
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
                placeholder="Type reply to user..."
                className="flex-1 rounded-xl border border-white/10 bg-[#0A0F18] px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-[#00E5FF]/50 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatInput.trim()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 py-2.5 text-xs font-semibold text-[#05070A] disabled:opacity-50"
              >
                {sendingChat ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Send</span>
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
            className="w-full max-w-md rounded-2xl border border-[#00E5FF]/30 bg-[#090E16] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/8 pb-4">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Precision Time Control
                </h3>
                <p className="font-mono-tech text-xs text-[#00E5FF]">{durationUser.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setDurationUser(null)}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Quick Plan Renewal */}
            <div className="mt-4">
              <div className="font-mono-tech mb-2 text-[10px] tracking-wider text-slate-500 uppercase">
                Quick Plan Renewal
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={durSaving}
                  onClick={() => handleQuickRenew('1m')}
                  className="cursor-pointer rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 px-3 py-2.5 text-xs font-semibold text-[#6ee7b7] transition hover:bg-[#10B981]/20"
                >
                  +1 Month (30d — 170₽)
                </button>
                <button
                  type="button"
                  disabled={durSaving}
                  onClick={() => handleQuickRenew('3m')}
                  className="cursor-pointer rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-3 py-2.5 text-xs font-semibold text-[#00E5FF] transition hover:bg-[#00E5FF]/20"
                >
                  +3 Months (90d — 450₽)
                </button>
              </div>
            </div>

            {/* Minute-Precision Custom Adjuster */}
            <div className="mt-5 border-t border-white/8 pt-4">
              <div className="font-mono-tech mb-2 text-[10px] tracking-wider text-slate-500 uppercase">
                Exact Adjustment (Days / Hours / Minutes)
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'add', label: 'Add' },
                    { id: 'subtract', label: 'Subtract' },
                    { id: 'set_from_now', label: 'Set From Now' },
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
                  { label: 'Days', val: durDays, set: setDurDays },
                  { label: 'Hours', val: durHours, set: setDurHours },
                  { label: 'Minutes', val: durMinutes, set: setDurMinutes },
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
                      className="font-mono-tech w-full rounded-xl border border-white/10 bg-[#05070A] px-3 py-2 text-sm text-white focus:border-[#00E5FF]/50 focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              {previewNewExpiry !== null && (
                <div className="font-mono-tech mt-4 rounded-xl border border-white/8 bg-[#05070A] px-3.5 py-2.5 text-[11px] text-slate-300">
                  New Expiration:{' '}
                  <span className="font-bold text-[#00E5FF]">
                    {new Date(previewNewExpiry * 1000).toLocaleString()}
                  </span>
                </div>
              )}

              <button
                type="button"
                disabled={durSaving}
                onClick={handleSaveDuration}
                className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-4 py-2.5 text-xs font-semibold text-[#05070A] transition hover:bg-[#33ecff] disabled:opacity-50"
              >
                {durSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Apply Exact Duration</span>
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
            className="w-full max-w-sm rounded-2xl border border-white/12 bg-[#090E16] p-6 shadow-2xl"
          >
            <h3 className="font-display text-base font-bold text-white">
              {banUser.is_banned === 1 ? 'Restore Account Access' : 'Suspend User Account'}
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              {banUser.is_banned === 1
                ? `Unban ${banUser.id} and re-enable their Happ subscription immediately.`
                : `Banning ${banUser.id} revokes their Happ servers on next refresh and blocks re-login.`}
            </p>
            {banUser.is_banned !== 1 && (
              <input
                type="text"
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Optional suspension reason..."
                className="mt-4 w-full rounded-xl border border-white/10 bg-[#05070A] px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-rose-500/50 focus:outline-none"
              />
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBanUser(null)}
                className="cursor-pointer rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300"
              >
                Cancel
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
                {banUser.is_banned === 1 ? 'Unban User' : 'Confirm Suspend'}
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
            className="w-full max-w-sm rounded-2xl border border-rose-500/35 bg-[#090E16] p-6 shadow-2xl"
          >
            <h3 className="font-display text-base font-bold text-rose-200">
              Delete User Permanently?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              This removes <span className="font-mono-tech text-white">{deleteUser.id}</span> and all
              their chat history from D1 and permanently revokes their bound activation code.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteUser(null)}
                className="cursor-pointer rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteSaving}
                onClick={handleConfirmDelete}
                className="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                {deleteSaving ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
