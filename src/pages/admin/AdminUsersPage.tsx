import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Download,
  Eye,
  Globe2,
  KeyRound,
  Loader2,
  Megaphone,
  MessageSquare,
  Play,
  RefreshCw,
  RotateCw,
  Search,
  Send,
  Server,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  StickyNote,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CountryFlag } from '../../components/CountryFlag';
import { SpotlightCard } from '../../components/SpotlightCard';
import {
  adminApi,
  type AdminUser,
  type AvailableCountryOption,
  type BulkActionType,
  type BulkScope,
  type UserSubPreview,
  type UserTierTag,
} from '../../lib/adminApi';
import type { ChatMessage } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { useAdminT } from '../../lib/locales/adminDict';
import { useUserControlsT } from '../../lib/locales/userControlsDict';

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

const QUOTA_PRESETS = [10, 20, 30, 50, 80, 120];
const TIER_OPTIONS: UserTierTag[] = ['standard', 'vip', 'trial', 'reseller'];

export function AdminUsersPage() {
  const { refreshCounts } = useOutletContext<{ refreshCounts: () => void }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { localeTag, dir } = useI18n();
  const a = useAdminT();
  const uc = useUserControlsT();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [availableCountries, setAvailableCountries] = useState<AvailableCountryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [clockOffset, setClockOffset] = useState(0);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const [search, setSearch] = useState(searchParams.get('focus') || '');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'expired' | 'banned'>('all');
  const [tierFilter, setTierFilter] = useState<'all' | UserTierTag>('all');
  const [toast, setToast] = useState<string | null>(null);

  // Multi-select state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // 1-on-1 Chat Drawer
  const [chatUser, setChatUser] = useState<AdminUser | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const chatBoxRef = useRef<HTMLDivElement | null>(null);
  const prevChatLenRef = useRef(0);

  // Deep User Command Drawer
  const [controlUser, setControlUser] = useState<AdminUser | null>(null);
  const [drawerTab, setDrawerTab] = useState<'controls' | 'preview'>('controls');
  const [ctrlLimit, setCtrlLimit] = useState(30);
  const [ctrlCountries, setCtrlCountries] = useState<string[]>([]);
  const [ctrlBanner, setCtrlBanner] = useState('');
  const [ctrlTier, setCtrlTier] = useState<UserTierTag>('standard');
  const [ctrlNote, setCtrlNote] = useState('');
  const [ctrlSaving, setCtrlSaving] = useState(false);
  const [tacticalBusy, setTacticalBusy] = useState<'shuffle' | 'rotate' | 'freeze' | null>(null);
  const [copiedSub, setCopiedSub] = useState(false);
  const [subPreview, setSubPreview] = useState<UserSubPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Instant Create Direct User Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createPlan, setCreatePlan] = useState<'1m' | '3m' | 'custom'>('1m');
  const [createDays, setCreateDays] = useState(7);
  const [createHours, setCreateHours] = useState(0);
  const [createLimit, setCreateLimit] = useState(30);
  const [createTier, setCreateTier] = useState<UserTierTag>('vip');
  const [createCountries, setCreateCountries] = useState<string[]>([]);
  const [createBanner, setCreateBanner] = useState('');
  const [createNote, setCreateNote] = useState('');
  const [createSaving, setCreateSaving] = useState(false);
  const [createdResult, setCreatedResult] = useState<{
    user_id: string;
    bound_code: string;
    encrypted_happ_url: string;
    raw_sub_url: string;
    expires_at: number;
  } | null>(null);

  // Bulk Command Modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkScope, setBulkScope] = useState<BulkScope>('selected');
  const [bulkAction, setBulkAction] = useState<BulkActionType>('broadcast_chat');
  const [bulkMessage, setBulkMessage] = useState('');
  const [bulkBanner, setBulkBanner] = useState('');
  const [bulkLimit, setBulkLimit] = useState(30);
  const [bulkCountries, setBulkCountries] = useState<string[]>([]);
  const [bulkUpdateCountries, setBulkUpdateCountries] = useState(false);
  const [bulkDurMode, setBulkDurMode] = useState<'add' | 'subtract' | 'set_from_now'>('add');
  const [bulkDays, setBulkDays] = useState(3);
  const [bulkHours, setBulkHours] = useState(0);
  const [bulkMinutes, setBulkMinutes] = useState(0);
  const [bulkTier, setBulkTier] = useState<UserTierTag>('vip');
  const [bulkBanReason, setBulkBanReason] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);

  // Duration Modal
  const [durationUser, setDurationUser] = useState<AdminUser | null>(null);
  const [durMode, setDurMode] = useState<'add' | 'subtract' | 'set_from_now'>('add');
  const [durDays, setDurDays] = useState(0);
  const [durHours, setDurHours] = useState(0);
  const [durMinutes, setDurMinutes] = useState(30);
  const [durSaving, setDurSaving] = useState(false);

  // Ban & Delete Modals
  const [banUser, setBanUser] = useState<AdminUser | null>(null);
  const [banReason, setBanReason] = useState('');
  const [banSaving, setBanSaving] = useState(false);

  const [deleteUser, setDeleteUser] = useState<AdminUser | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);

  const formatDateTime = useCallback(
    (ts: number | null): string => {
      if (!ts) return '-';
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
    window.setTimeout(() => setToast(null), 4000);
  };

  const loadUsers = useCallback(async () => {
    try {
      const data = await adminApi.getUsers();
      setUsers(data.users);
      setAvailableCountries(data.available_countries || []);
      const localNow = Math.floor(Date.now() / 1000);
      setClockOffset(data.server_now - localNow);
      setNowSec(data.server_now);
      // Prune deleted IDs from current selection
      const validSet = new Set(data.users.map((u) => u.id));
      setSelectedIds((prev) => {
        const next = new Set<string>();
        prev.forEach((id) => {
          if (validSet.has(id)) next.add(id);
        });
        return next;
      });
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

  const loadSubPreview = useCallback(async (userId: string) => {
    setPreviewLoading(true);
    try {
      const data = await adminApi.previewUserSub(userId);
      setSubPreview(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Preview error');
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  const openControlDrawer = (u: AdminUser, initialTab: 'controls' | 'preview' = 'controls') => {
    setControlUser(u);
    setDrawerTab(initialTab);
    setCtrlLimit(u.server_limit || 30);
    setCtrlCountries(Array.isArray(u.preferred_countries) ? u.preferred_countries : []);
    setCtrlBanner(u.happ_announce || '');
    setCtrlTier((u.tier_tag as UserTierTag) || 'standard');
    setCtrlNote(u.admin_note || '');
    setCopiedSub(false);
    setSubPreview(null);
    if (initialTab === 'preview') {
      loadSubPreview(u.id);
    }
  };

  const handleFreezeSingle = async () => {
    if (!controlUser || tacticalBusy) return;
    setTacticalBusy('freeze');
    try {
      const res = await adminApi.freezeUser(controlUser.id);
      await loadUsers();
      setControlUser((prev) =>
        prev
          ? {
              ...prev,
              expires_at: res.expires_at,
              paused_remaining_seconds: res.paused_remaining_seconds,
              status: res.paused ? 'paused' : 'active',
            }
          : null
      );
      showToast(res.paused ? uc.frozenDone : uc.resumedDone);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error');
    } finally {
      setTacticalBusy(null);
    }
  };

  const handleCopyWelcomeKit = async (u: AdminUser) => {
    try {
      const preview = subPreview?.user_id === u.id ? subPreview : await adminApi.previewUserSub(u.id);
      const expText = formatDateTime(u.expires_at);
      const lines = [
        `NULLGATE VPN${u.tier_tag === 'vip' ? ' • VIP' : ''}`,
        `ID: ${u.id}`,
        u.bound_code ? `Code: ${u.bound_code}` : null,
        `Valid until: ${expText}`,
        `Portal: ${window.location.origin}/profile`,
        `Happ Link: ${preview.encrypted_happ_url}`,
      ].filter(Boolean);
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast(uc.welcomeKitCopied);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Copy failed');
    }
  };

  const handleCreateDirectUser = async () => {
    if (createSaving) return;
    setCreateSaving(true);
    try {
      const res = await adminApi.createDirectUser({
        plan_type: createPlan,
        days: createPlan === 'custom' ? createDays : undefined,
        hours: createPlan === 'custom' ? createHours : undefined,
        server_limit: createLimit,
        preferred_countries: createCountries,
        happ_announce: createBanner.trim() || null,
        tier_tag: createTier,
        admin_note: createNote.trim() || null,
      });
      setCreatedResult(res);
      await loadUsers();
      refreshCounts();
      showToast(`${res.user_id} ✓`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create user');
    } finally {
      setCreateSaving(false);
    }
  };

  const handleExportCsv = () => {
    const list =
      selectedIds.size > 0
        ? users.filter((u) => selectedIds.has(u.id))
        : filteredUsers;
    const esc = (v: unknown) => {
      const s = v == null ? '' : String(v);
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };
    const header = [
      'user_id',
      'bound_code',
      'tier',
      'plan',
      'status',
      'server_limit',
      'preferred_countries',
      'expires_at_iso',
      'sub_fetch_count',
      'unique_ips_24h',
      'admin_note',
    ].join(',');
    const rows = list.map((u) =>
      [
        u.id,
        u.bound_code || '',
        u.tier_tag || 'standard',
        u.plan_type,
        u.status,
        u.server_limit || 30,
        (u.preferred_countries || []).join('|'),
        new Date(u.expires_at * 1000).toISOString(),
        u.sub_fetch_count || 0,
        u.unique_ips_24h || 0,
        u.admin_note || '',
      ]
        .map(esc)
        .join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nullgate-users-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const toggleCountryInList = (cc: string, setter: React.Dispatch<React.SetStateAction<string[]>>) => {
    setter((prev) => (prev.includes(cc) ? prev.filter((x) => x !== cc) : [...prev, cc]));
  };

  const handleSaveControls = async () => {
    if (!controlUser || ctrlSaving) return;
    setCtrlSaving(true);
    try {
      const res = await adminApi.updateUserControls(controlUser.id, {
        server_limit: ctrlLimit,
        preferred_countries: ctrlCountries,
        happ_announce: ctrlBanner.trim() || null,
        tier_tag: ctrlTier,
        admin_note: ctrlNote.trim() || null,
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === controlUser.id
            ? {
                ...u,
                server_limit: res.server_limit,
                preferred_countries: res.preferred_countries,
                happ_announce: res.happ_announce,
                tier_tag: res.tier_tag,
                admin_note: res.admin_note,
              }
            : u
        )
      );
      setControlUser((prev) =>
        prev
          ? {
              ...prev,
              server_limit: res.server_limit,
              preferred_countries: res.preferred_countries,
              happ_announce: res.happ_announce,
              tier_tag: res.tier_tag,
              admin_note: res.admin_note,
            }
          : null
      );
      showToast(`${controlUser.id} • ${res.server_limit} ${uc.serversShort} ✓`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error');
    } finally {
      setCtrlSaving(false);
    }
  };

  const handleShuffleSingle = async () => {
    if (!controlUser || tacticalBusy) return;
    setTacticalBusy('shuffle');
    try {
      const res = await adminApi.shuffleUserNodes(controlUser.id);
      setUsers((prev) =>
        prev.map((u) => (u.id === controlUser.id ? { ...u, sub_salt: res.sub_salt } : u))
      );
      setControlUser((prev) => (prev ? { ...prev, sub_salt: res.sub_salt } : null));
      showToast(uc.shuffleDone);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error');
    } finally {
      setTacticalBusy(null);
    }
  };

  const handleRotateToken = async () => {
    if (!controlUser || tacticalBusy) return;
    setTacticalBusy('rotate');
    try {
      const res = await adminApi.rotateUserToken(controlUser.id);
      setUsers((prev) =>
        prev.map((u) => (u.id === controlUser.id ? { ...u, sub_token: res.sub_token } : u))
      );
      setControlUser((prev) => (prev ? { ...prev, sub_token: res.sub_token } : null));
      showToast(uc.rotateDone);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error');
    } finally {
      setTacticalBusy(null);
    }
  };

  const handleCopySubUrl = async (subToken: string) => {
    const url = `${window.location.origin}/api/sub/${subToken}`;
    await navigator.clipboard.writeText(url);
    setCopiedSub(true);
    showToast(uc.subCopied);
    window.setTimeout(() => setCopiedSub(false), 2000);
  };

  const openBulkModal = (action: BulkActionType, defaultScope?: BulkScope) => {
    setBulkAction(action);
    setBulkScope(defaultScope ?? (selectedIds.size > 0 ? 'selected' : 'all'));
    setBulkOpen(true);
  };

  const handleExecuteBulk = async () => {
    if (bulkSaving) return;
    setBulkSaving(true);
    try {
      const res = await adminApi.runBulkUsers({
        scope: bulkScope,
        user_ids: bulkScope === 'selected' ? Array.from(selectedIds) : undefined,
        action: bulkAction,
        message: bulkAction === 'broadcast_chat' ? bulkMessage : undefined,
        happ_announce: bulkAction === 'set_announce' ? bulkBanner : undefined,
        server_limit: bulkAction === 'set_server_limit' ? bulkLimit : undefined,
        preferred_countries:
          bulkAction === 'set_server_limit' && bulkUpdateCountries ? bulkCountries : undefined,
        update_countries: bulkAction === 'set_server_limit' ? bulkUpdateCountries : undefined,
        mode: bulkAction === 'adjust_duration' ? bulkDurMode : undefined,
        days: bulkAction === 'adjust_duration' ? bulkDays : undefined,
        hours: bulkAction === 'adjust_duration' ? bulkHours : undefined,
        minutes: bulkAction === 'adjust_duration' ? bulkMinutes : undefined,
        tier_tag: bulkAction === 'set_tier' ? bulkTier : undefined,
        ban_reason: bulkAction === 'ban' ? bulkBanReason : undefined,
      });
      await loadUsers();
      refreshCounts();
      if (bulkAction === 'delete') setSelectedIds(new Set());
      if (bulkAction === 'broadcast_chat') setBulkMessage('');
      setBulkOpen(false);
      showToast(uc.bulkSuccess(res.affected));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error');
    } finally {
      setBulkSaving(false);
    }
  };

  const handleInstantBulkShuffle = async () => {
    if (selectedIds.size === 0 || bulkSaving) return;
    setBulkSaving(true);
    try {
      const res = await adminApi.runBulkUsers({
        scope: 'selected',
        user_ids: Array.from(selectedIds),
        action: 'shuffle_nodes',
      });
      await loadUsers();
      showToast(uc.bulkSuccess(res.affected));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error');
    } finally {
      setBulkSaving(false);
    }
  };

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
      if (controlUser?.id === deleteUser.id) setControlUser(null);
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

  const bulkScopeCounts = useMemo(() => {
    let active = 0;
    let expired = 0;
    let vip = 0;
    for (const u of users) {
      if (u.is_banned !== 1 && u.paused_remaining_seconds == null && u.expires_at > nowSec) active++;
      else if (u.is_banned !== 1 && u.paused_remaining_seconds == null && u.expires_at <= nowSec) expired++;
      if (u.tier_tag === 'vip') vip++;
    }
    return {
      selected: selectedIds.size,
      all: users.length,
      active,
      expired,
      vip,
      banned: kpis.banned,
    };
  }, [users, selectedIds.size, nowSec, kpis.banned]);

  const bulkAffectedCount = bulkScopeCounts[bulkScope] ?? 0;

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const liveStatus = u.is_banned === 1 ? 'banned' : u.expires_at <= nowSec ? 'expired' : 'active';
      if (statusFilter !== 'all' && liveStatus !== statusFilter) return false;
      if (tierFilter !== 'all' && (u.tier_tag || 'standard') !== tierFilter) return false;
      if (!q) return true;
      return (
        u.id.toLowerCase().includes(q) ||
        (u.bound_code || '').toLowerCase().includes(q) ||
        (u.code_batch_label || '').toLowerCase().includes(q) ||
        (u.admin_note || '').toLowerCase().includes(q)
      );
    });
  }, [users, search, statusFilter, tierFilter, nowSec]);

  const allVisibleSelected =
    filteredUsers.length > 0 && filteredUsers.every((u) => selectedIds.has(u.id));

  const toggleRowSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredUsers.forEach((u) => next.delete(u.id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredUsers.forEach((u) => next.add(u.id));
        return next;
      });
    }
  };

  const smartSelect = (mode: 'all' | 'active' | 'expired' | 'vip') => {
    const matching = users.filter((u) => {
      if (mode === 'all') return true;
      if (mode === 'active') return u.is_banned !== 1 && u.expires_at > nowSec;
      if (mode === 'expired') return u.is_banned !== 1 && u.expires_at <= nowSec;
      return u.tier_tag === 'vip';
    });
    setSelectedIds(new Set(matching.map((u) => u.id)));
  };

  const tierLabel = (tier: string) => {
    if (tier === 'vip') return uc.tierVip;
    if (tier === 'trial') return uc.tierTrial;
    if (tier === 'reseller') return uc.tierReseller;
    return uc.tierStandard;
  };

  const kpiCards = [
    { label: a.users.kpiTotal, value: kpis.total, icon: Users, dot: 'bg-[#A1A6B3]' },
    { label: a.users.kpiActive, value: kpis.active, icon: CheckCircle2, dot: 'bg-emerald-400' },
    { label: a.users.kpiExpired, value: kpis.expired, icon: Clock, dot: 'bg-amber-400' },
    { label: a.users.kpiBanned, value: kpis.banned, icon: ShieldAlert, dot: 'bg-rose-400' },
    { label: a.users.kpiUnread, value: kpis.unread, icon: MessageSquare, dot: 'bg-[#2DD4BF]' },
  ];

  const statusTabs = [
    { id: 'all', label: a.common.all },
    { id: 'active', label: a.common.active },
    { id: 'expired', label: a.common.expired },
    { id: 'banned', label: a.common.banned },
  ] as const;

  return (
    <div className="space-y-6 pb-24">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {a.users.title}
          </h1>
          <p className="mt-1 text-xs text-slate-300 sm:text-sm">{a.users.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCreatedResult(null);
              setCreateOpen(true);
            }}
            className="btn-primary inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>{uc.btnCreateUser}</span>
          </button>

          <button
            type="button"
            disabled={users.length === 0}
            onClick={() => openBulkModal('broadcast_chat', selectedIds.size > 0 ? 'selected' : 'all')}
            className="btn-secondary inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium disabled:opacity-40"
          >
            <Megaphone className="h-3.5 w-3.5 text-[#2DD4BF]" />
            <span>{uc.btnBroadcast}</span>
          </button>

          <button
            type="button"
            disabled={users.length === 0}
            onClick={handleExportCsv}
            className="btn-secondary inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5 text-slate-300" />
            <span>{uc.btnExportCsv}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              loadUsers();
              refreshCounts();
            }}
            className="btn-secondary inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium"
          >
            <RefreshCw className="h-3.5 w-3.5 text-slate-300" />
            <span>{a.common.refresh}</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-4 py-2.5 text-xs font-medium text-[#6ee7b7]">
          {toast}
        </div>
      )}

      {/* Unified Architectural KPI Frame */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.07] sm:grid-cols-3 lg:grid-cols-5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <SpotlightCard key={card.label} className="p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 truncate text-[11px] font-medium text-[#A1A6B3]">
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${card.dot}`} />
                  <span className="truncate">{card.label}</span>
                </span>
                <Icon className="h-3.5 w-3.5 shrink-0 text-[#6E7382]" />
              </div>
              <div
                dir="ltr"
                className="font-mono-tech mt-3 text-3xl font-semibold tracking-tight text-[#F3F4F6]"
              >
                {card.value}
              </div>
            </SpotlightCard>
          );
        })}
      </div>

      {/* Control Bar + Smart Multi-Select Strip */}
      <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#181A20] p-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 lg:max-w-md">
            <Search className="pointer-events-none absolute top-1/2 start-3.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={a.users.searchPlaceholder}
              className="font-mono-tech w-full rounded-lg border border-white/[0.08] bg-[#111216] py-2 ps-9 pe-4 text-xs text-white placeholder:text-zinc-600 focus:border-white/25 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap gap-1 rounded-lg border border-white/[0.08] bg-[#111216] p-1">
              {statusTabs.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition ${
                    statusFilter === st.id
                      ? 'bg-white/[0.1] text-white'
                      : 'text-slate-300 hover:text-zinc-200'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as 'all' | UserTierTag)}
              className="rounded-lg border border-white/[0.08] bg-[#111216] px-3 py-2 text-xs text-slate-200 focus:border-white/25 focus:outline-none"
            >
              <option value="all">{uc.tierFilterAll}</option>
              {TIER_OPTIONS.map((tOpt) => (
                <option key={tOpt} value={tOpt}>
                  {tierLabel(tOpt)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Smart Quick-Select Pills */}
        {users.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => smartSelect('all')}
                className="cursor-pointer rounded-md border border-white/[0.08] bg-[#111216] px-2.5 py-1 text-slate-300 transition hover:border-white/20 hover:text-white"
              >
                {uc.selectAll} ({users.length})
              </button>
              <button
                type="button"
                onClick={() => smartSelect('active')}
                className="cursor-pointer rounded-md border border-white/[0.08] bg-[#111216] px-2.5 py-1 text-slate-300 transition hover:border-emerald-400/35 hover:text-emerald-300"
              >
                {uc.selectActive} ({kpis.active})
              </button>
              <button
                type="button"
                onClick={() => smartSelect('expired')}
                className="cursor-pointer rounded-md border border-white/[0.08] bg-[#111216] px-2.5 py-1 text-slate-300 transition hover:border-amber-400/35 hover:text-amber-300"
              >
                {uc.selectExpired} ({kpis.expired})
              </button>
              <button
                type="button"
                onClick={() => smartSelect('vip')}
                className="cursor-pointer rounded-md border border-white/[0.08] bg-[#111216] px-2.5 py-1 text-slate-300 transition hover:border-[#2DD4BF]/35 hover:text-[#2DD4BF]"
              >
                {uc.selectVip} ({users.filter((u) => u.tier_tag === 'vip').length})
              </button>
            </div>

            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-slate-300 transition hover:text-white"
              >
                <X className="h-3 w-3" />
                <span>
                  {uc.selectedCount(selectedIds.size)} • {uc.clearSelection}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Users Table */}
      <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#181A20]">
        {loading ? (
          <div className="py-16 text-center">
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-slate-300" />
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.03] text-slate-300">
              <Users className="h-5 w-5" />
            </div>
            <h3 className="font-display mt-4 text-base font-semibold text-white">
              {a.users.emptyTitle}
            </h3>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-300">
              {a.users.emptyDesc}
            </p>
            <Link
              to="/admin/codes"
              className="btn-primary mt-5 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{a.users.emptyCta}</span>
              <ArrowRight className={`h-3.5 w-3.5 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1060px] text-start text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] bg-[#1D2028] font-mono-tech text-[10px] tracking-[0.12em] text-slate-400 uppercase">
                  <th className="w-10 px-3 py-3 text-center">
                    <button
                      type="button"
                      onClick={toggleAllVisible}
                      aria-label={uc.selectAll}
                      className={`inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded border transition ${
                        allVisibleSelected
                          ? 'border-[#2DD4BF] bg-[#2DD4BF] text-[#111216]'
                          : 'border-white/20 bg-[#111216] hover:border-white/40'
                      }`}
                    >
                      {allVisibleSelected && <Check className="h-3 w-3 stroke-[3]" />}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-start">{a.users.colUser}</th>
                  <th className="px-4 py-3 text-start">{a.users.colBoundCode}</th>
                  <th className="px-4 py-3 text-start">{uc.colAllocation}</th>
                  <th className="px-4 py-3 text-start">{a.users.colRemaining}</th>
                  <th className="px-4 py-3 text-start">{a.users.colStatus}</th>
                  <th className="px-4 py-3 text-start">{a.users.colLastSync}</th>
                  <th className="px-4 py-3 text-end">{a.users.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredUsers.map((u) => {
                  const isPaused = u.paused_remaining_seconds != null;
                  const liveStatus =
                    u.is_banned === 1
                      ? 'banned'
                      : isPaused
                        ? 'paused'
                        : u.expires_at <= nowSec
                          ? 'expired'
                          : 'active';
                  const isSelected = selectedIds.has(u.id);
                  const quota = u.server_limit || 30;
                  const lockedCountries = Array.isArray(u.preferred_countries)
                    ? u.preferred_countries
                    : [];

                  return (
                    <tr
                      key={u.id}
                      className={`transition ${
                        isSelected ? 'bg-[#2DD4BF]/[0.06]' : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <td className="px-3 py-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => toggleRowSelect(u.id)}
                          className={`inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded border transition ${
                            isSelected
                              ? 'border-[#2DD4BF] bg-[#2DD4BF] text-[#111216]'
                              : 'border-white/20 bg-[#111216] hover:border-white/40'
                          }`}
                        >
                          {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                        </button>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span dir="ltr" className="font-mono-tech font-semibold text-white">
                            {u.id}
                          </span>
                          {u.tier_tag === 'vip' && (
                            <span className="font-mono-tech inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-400/12 px-1.5 py-0.5 text-[9px] font-bold text-amber-300 uppercase">
                              <Crown className="h-2.5 w-2.5" /> VIP
                            </span>
                          )}
                          {u.tier_tag === 'trial' && (
                            <span className="font-mono-tech rounded border border-sky-400/30 bg-sky-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-sky-300 uppercase">
                              TRIAL
                            </span>
                          )}
                          {u.tier_tag === 'reseller' && (
                            <span className="font-mono-tech rounded border border-purple-400/30 bg-purple-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-purple-300 uppercase">
                              RESELLER
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-400">
                          {a.users.joined}: {formatDateTime(u.created_at)}
                        </div>
                        {u.admin_note && (
                          <div className="mt-1 inline-flex max-w-[200px] items-center gap-1 truncate text-[10px] text-slate-300">
                            <StickyNote className="h-2.5 w-2.5 shrink-0 text-[#2DD4BF]" />
                            <span className="truncate">{u.admin_note}</span>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        {u.bound_code ? (
                          <div>
                            <span
                              dir="ltr"
                              className="font-mono-tech inline-block rounded border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-[#2DD4BF]"
                            >
                              {u.bound_code}
                            </span>
                            <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400">
                              <span className="font-mono-tech uppercase">{u.plan_type}</span>
                              {u.code_batch_label && <span>• {u.code_batch_label}</span>}
                            </div>
                          </div>
                        ) : (
                          <span className="text-zinc-600">-</span>
                        )}
                      </td>

                      {/* NEW: Quota / Regions / Custom Banner Cell (clickable -> Control Drawer) */}
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => openControlDrawer(u)}
                          className="group flex cursor-pointer flex-col items-start gap-1 text-start"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`font-mono-tech inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold transition group-hover:border-[#2DD4BF]/50 ${
                                quota !== 30
                                  ? 'border-[#2DD4BF]/35 bg-[#2DD4BF]/12 text-[#5EEAD4]'
                                  : 'border-white/[0.09] bg-white/[0.03] text-slate-200'
                              }`}
                            >
                              <Server className="h-2.5 w-2.5" />
                              <span>
                                {quota} {uc.serversShort}
                              </span>
                            </span>

                            {u.happ_announce && (
                              <span
                                title={u.happ_announce}
                                className="inline-flex items-center gap-1 rounded border border-emerald-400/25 bg-emerald-400/10 px-1.5 py-0.5 text-[9px] font-medium text-emerald-300"
                              >
                                <Megaphone className="h-2.5 w-2.5" />
                                <span>{uc.customBannerBadge}</span>
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1 text-[10px] text-slate-400">
                            {lockedCountries.length > 0 ? (
                              <>
                                {lockedCountries.slice(0, 4).map((cc) => (
                                  <span
                                    key={cc}
                                    className="inline-flex items-center gap-1 rounded bg-white/[0.04] px-1.5 py-0.5 text-slate-200"
                                  >
                                    <CountryFlag code={cc} name={cc} size="xs" />
                                    <span className="font-mono-tech text-[9px]">{cc}</span>
                                  </span>
                                ))}
                                {lockedCountries.length > 4 && (
                                  <span className="font-mono-tech text-[9px] text-slate-400">
                                    +{lockedCountries.length - 4}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <Globe2 className="h-2.5 w-2.5 text-slate-500" />
                                <span>{uc.allCountries}</span>
                              </span>
                            )}
                          </div>
                        </button>
                      </td>

                      <td className="px-4 py-3.5">
                        <div
                          dir="ltr"
                          className={`font-mono-tech font-semibold ${
                            liveStatus === 'paused'
                              ? 'text-sky-300'
                              : liveStatus === 'active'
                                ? 'text-white'
                                : 'text-rose-400'
                          }`}
                        >
                          {liveStatus === 'paused'
                            ? formatRemaining(
                                nowSec + (u.paused_remaining_seconds || 0),
                                nowSec,
                                a.common.expired
                              )
                            : formatRemaining(u.expires_at, nowSec, a.common.expired)}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-400">
                          {liveStatus === 'paused'
                            ? uc.statusPaused
                            : `${a.users.until} ${formatDateTime(u.expires_at)}`}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        {liveStatus === 'active' && (
                          <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-md border border-[#10B981]/25 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-semibold text-[#10B981]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                            {a.common.active}
                          </span>
                        )}
                        {liveStatus === 'paused' && (
                          <span className="font-mono-tech inline-flex items-center gap-1 rounded-md border border-sky-400/35 bg-sky-400/12 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                            <Snowflake className="h-3 w-3" /> {uc.statusPaused}
                          </span>
                        )}
                        {liveStatus === 'expired' && (
                          <span className="font-mono-tech inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                            {a.common.expired}
                          </span>
                        )}
                        {liveStatus === 'banned' && (
                          <span className="font-mono-tech inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                            <ShieldAlert className="h-3 w-3" /> {a.common.banned}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-mono-tech text-[11px] text-slate-300">
                          {formatDateTime(u.last_sub_fetch_at)}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono-tech text-[10px]">
                          <span className="text-slate-400">
                            {u.sub_fetch_count || 0} {uc.syncsLabel}
                          </span>
                          {(u.unique_ips_24h || 0) > 0 && (
                            <span
                              title={
                                (u.unique_ips_24h || 0) >= 4 ? uc.shareWarning : undefined
                              }
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                                (u.unique_ips_24h || 0) >= 4
                                  ? 'border border-amber-400/40 bg-amber-500/15 text-amber-300'
                                  : 'bg-white/[0.04] text-slate-300'
                              }`}
                            >
                              {(u.unique_ips_24h || 0) >= 4 && (
                                <AlertTriangle className="h-2.5 w-2.5" />
                              )}
                              <span>
                                {u.unique_ips_24h} {uc.ips24hLabel}
                              </span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openControlDrawer(u)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2DD4BF]/30 bg-[#2DD4BF]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#5EEAD4] transition hover:border-[#2DD4BF]/55 hover:bg-[#2DD4BF]/18"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            <span>{uc.btnControl}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setChatUser(u)}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                              u.unread_count > 0
                                ? 'border-rose-500/35 bg-rose-500/12 text-rose-200'
                                : 'border-white/[0.09] bg-white/[0.03] text-zinc-200 hover:border-white/20 hover:bg-white/[0.06]'
                            }`}
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>{a.users.btnChat}</span>
                            {u.unread_count > 0 && (
                              <span className="font-mono-tech ms-0.5 rounded bg-rose-500 px-1.5 text-[9px] font-bold text-white">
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
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:border-white/20 hover:bg-white/[0.06]"
                          >
                            <Clock className="h-3.5 w-3.5 text-slate-300" />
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
                                ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]'
                                : 'border-white/[0.09] bg-white/[0.03] text-amber-300 hover:border-amber-400/35'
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
                            className="inline-flex cursor-pointer items-center rounded-lg border border-white/[0.09] bg-white/[0.03] p-1.5 text-rose-400 transition hover:border-rose-500/40 hover:bg-rose-500/10"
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

      {/* Sleek Single-Row Floating Bulk Command Dock (Linear / Stripe discipline) */}
      {selectedIds.size > 0 && (
        <div className="pointer-events-none fixed inset-x-4 bottom-6 z-40 flex justify-center">
          <div className="pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/[0.14] bg-[#161922]/96 px-2.5 py-2 shadow-[0_24px_60px_-10px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md">
            <div className="flex shrink-0 items-center gap-1.5 pe-1">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#2DD4BF]/15 px-3 py-1.5 text-xs font-semibold text-[#5EEAD4]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#2DD4BF]" />
                <span>{uc.selectedCount(selectedIds.size)}</span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.07] hover:text-white"
                title={uc.clearSelection}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <span className="h-5 w-px shrink-0 bg-white/[0.1]" />

            <button
              type="button"
              onClick={() => openBulkModal('broadcast_chat', 'selected')}
              className="btn-primary inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{uc.dockBroadcast}</span>
            </button>

            <button
              type="button"
              onClick={() => openBulkModal('adjust_duration', 'selected')}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/[0.07] hover:text-white"
            >
              <Clock className="h-3.5 w-3.5 text-emerald-400" />
              <span>{uc.dockTime}</span>
            </button>

            <button
              type="button"
              onClick={() => openBulkModal('set_server_limit', 'selected')}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/[0.07] hover:text-white"
            >
              <Server className="h-3.5 w-3.5 text-[#2DD4BF]" />
              <span>{uc.dockQuota}</span>
            </button>

            <button
              type="button"
              onClick={() => openBulkModal('set_announce', 'selected')}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/[0.07] hover:text-white"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-300" />
              <span>{uc.bulkModalTitle.split(' ')[0]}</span>
            </button>

            <span className="h-5 w-px shrink-0 bg-white/[0.1]" />

            <button
              type="button"
              disabled={bulkSaving}
              onClick={handleInstantBulkShuffle}
              title={uc.dockShuffle}
              className="inline-flex shrink-0 cursor-pointer items-center rounded-xl p-2 text-sky-300 transition hover:bg-sky-400/12 disabled:opacity-45"
            >
              <Shuffle className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => openBulkModal('ban', 'selected')}
              title={uc.dockBan}
              className="inline-flex shrink-0 cursor-pointer items-center rounded-xl p-2 text-amber-300 transition hover:bg-amber-400/12"
            >
              <Ban className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => openBulkModal('delete', 'selected')}
              title={uc.dockDelete}
              className="inline-flex shrink-0 cursor-pointer items-center rounded-xl p-2 text-rose-400 transition hover:bg-rose-500/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Deep Per-User Command Profile Slide-over Drawer */}
      {controlUser && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
          onClick={() => setControlUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-lg flex-col border-s border-white/[0.1] bg-[#181A20] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#1D2028] px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-[#2DD4BF]" />
                  <h3 className="font-display truncate text-sm font-semibold text-white">
                    {uc.drawerTitle}
                  </h3>
                </div>
                <p dir="ltr" className="font-mono-tech mt-0.5 text-[11px] text-[#2DD4BF]">
                  {controlUser.id} {controlUser.bound_code ? `• ${controlUser.bound_code}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setControlUser(null)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Drawer Mode Tabs: Controls vs Live Happ X-Ray Preview */}
            <div className="grid grid-cols-2 border-b border-white/[0.08] bg-[#161820] p-1.5">
              <button
                type="button"
                onClick={() => setDrawerTab('controls')}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                  drawerTab === 'controls'
                    ? 'bg-white/[0.1] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{uc.btnControl}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerTab('preview');
                  loadSubPreview(controlUser.id);
                }}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                  drawerTab === 'preview'
                    ? 'bg-[#2DD4BF]/15 text-[#5EEAD4]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{uc.previewBtn}</span>
              </button>
            </div>

            {/* Body */}
            {drawerTab === 'preview' ? (
              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                {previewLoading ? (
                  <div className="py-16 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#2DD4BF]" />
                  </div>
                ) : subPreview ? (
                  <>
                    {/* Mini Happ Card Preview */}
                    <div className="overflow-hidden rounded-xl border border-[#2DD4BF]/25 bg-[#121622]">
                      <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#171C2B] px-4 py-3">
                        <span className="font-display text-sm font-bold text-white">
                          {subPreview.happ_title}
                        </span>
                        <span className="font-mono-tech rounded bg-[#2DD4BF]/15 px-2 py-0.5 text-[10px] font-semibold text-[#5EEAD4]">
                          {subPreview.server_count} {uc.serversShort}
                        </span>
                      </div>
                      <div className="border-b border-white/[0.06] bg-[#141825] px-4 py-2.5 text-[11px] leading-relaxed text-slate-300">
                        {subPreview.happ_announce}
                      </div>
                      <div className="max-h-[420px] divide-y divide-white/[0.06] overflow-y-auto">
                        {subPreview.servers.length === 0 ? (
                          <div className="py-8 text-center text-xs text-slate-400">
                            {uc.previewEmpty}
                          </div>
                        ) : (
                          subPreview.servers.map((srv, idx) => (
                            <div
                              key={srv.id}
                              className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span className="font-mono-tech w-5 text-[10px] text-slate-500">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <CountryFlag
                                  code={srv.country_code}
                                  name={srv.country_name}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="truncate font-medium text-white">
                                    {srv.country_name}
                                  </div>
                                  <div className="font-mono-tech truncate text-[10px] text-slate-400">
                                    {srv.protocol} · :{srv.port}
                                  </div>
                                </div>
                              </div>
                              <span
                                dir="ltr"
                                className="font-mono-tech shrink-0 text-[11px] font-semibold text-[#2DD4BF]"
                              >
                                {srv.ping_ms}ms
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopyWelcomeKit(controlUser)}
                      className="btn-primary flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{uc.welcomeKitBtn}</span>
                    </button>
                  </>
                ) : null}
              </div>
            ) : (
            <div className="flex-1 space-y-6 overflow-y-auto p-5">
              {/* 1. Exact Server Quota Slider + Presets */}
              <div className="rounded-xl border border-white/[0.08] bg-[#12141A] p-4">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-display text-xs font-semibold text-white">
                    {uc.quotaLabel}
                  </label>
                  <span
                    dir="ltr"
                    className="font-mono-tech rounded-md border border-[#2DD4BF]/35 bg-[#2DD4BF]/12 px-2.5 py-0.5 text-sm font-bold text-[#5EEAD4]"
                  >
                    {ctrlLimit} {uc.serversShort}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{uc.quotaHint}</p>

                <div className="mt-4 flex items-center gap-3">
                  <input
                    type="range"
                    min={1}
                    max={150}
                    value={ctrlLimit}
                    onChange={(e) => setCtrlLimit(Number(e.target.value))}
                    className="h-1.5 flex-1 cursor-pointer accent-[#2DD4BF]"
                  />
                  <input
                    type="number"
                    min={1}
                    max={150}
                    value={ctrlLimit}
                    onChange={(e) =>
                      setCtrlLimit(Math.max(1, Math.min(150, Number(e.target.value) || 1)))
                    }
                    className="font-mono-tech w-16 rounded-lg border border-white/[0.1] bg-[#181A20] px-2.5 py-1.5 text-center text-xs font-semibold text-white"
                  />
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {QUOTA_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCtrlLimit(n)}
                      className={`font-mono-tech cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                        ctrlLimit === n
                          ? 'border-[#2DD4BF]/50 bg-[#2DD4BF]/15 text-[#5EEAD4]'
                          : 'border-white/[0.08] bg-[#181A20] text-slate-300 hover:border-white/20 hover:text-white'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Exit Country Lock Multi-Picker (Real SVG Flags) */}
              <div className="rounded-xl border border-white/[0.08] bg-[#12141A] p-4">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-display text-xs font-semibold text-white">
                    {uc.countriesLabel}
                  </label>
                  <button
                    type="button"
                    onClick={() => setCtrlCountries([])}
                    className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                      ctrlCountries.length === 0
                        ? 'border-[#2DD4BF]/40 bg-[#2DD4BF]/12 text-[#5EEAD4]'
                        : 'border-white/[0.08] bg-[#181A20] text-slate-300 hover:text-white'
                    }`}
                  >
                    {uc.countriesAllBtn}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{uc.countriesHint}</p>

                <div className="mt-3 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto pe-1">
                  {availableCountries.map((c) => {
                    const active = ctrlCountries.includes(c.country_code);
                    return (
                      <button
                        key={c.country_code}
                        type="button"
                        onClick={() => toggleCountryInList(c.country_code, setCtrlCountries)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] transition ${
                          active
                            ? 'border-[#2DD4BF]/55 bg-[#2DD4BF]/15 text-white'
                            : 'border-white/[0.08] bg-[#181A20] text-slate-300 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <CountryFlag code={c.country_code} name={c.country_name} size="xs" />
                        <span>{c.country_name}</span>
                        <span className="font-mono-tech text-[10px] text-slate-400">{c.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Live In-App Happ Announcement Banner */}
              <div className="rounded-xl border border-white/[0.08] bg-[#12141A] p-4">
                <label className="font-display block text-xs font-semibold text-white">
                  {uc.bannerLabel}
                </label>
                <textarea
                  rows={2}
                  maxLength={280}
                  value={ctrlBanner}
                  onChange={(e) => setCtrlBanner(e.target.value)}
                  placeholder={uc.bannerPlaceholder}
                  className="mt-2.5 w-full resize-none rounded-lg border border-white/[0.09] bg-[#181A20] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-[#2DD4BF]/45 focus:outline-none"
                />
                <div className="mt-2.5 rounded-lg border border-white/[0.07] bg-[#191D29] px-3 py-2">
                  <div className="font-mono-tech text-[9px] tracking-wider text-slate-400 uppercase">
                    {uc.bannerPreviewLabel}
                  </div>
                  <div className="mt-1 text-[11px] leading-relaxed text-slate-200">
                    {ctrlBanner.trim() || uc.bannerDefaultPreview}
                  </div>
                </div>
              </div>

              {/* 4. Account Tier & Private CRM Note */}
              <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12141A] p-4">
                <div>
                  <label className="font-display block text-xs font-semibold text-white">
                    {uc.tierLabel}
                  </label>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {TIER_OPTIONS.map((tOpt) => (
                      <button
                        key={tOpt}
                        type="button"
                        onClick={() => setCtrlTier(tOpt)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition ${
                          ctrlTier === tOpt
                            ? 'border-[#2DD4BF]/50 bg-[#2DD4BF]/15 text-white'
                            : 'border-white/[0.08] bg-[#181A20] text-slate-300 hover:border-white/20'
                        }`}
                      >
                        {tierLabel(tOpt)}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="font-display block text-xs font-semibold text-white">
                    {uc.noteLabel}
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={ctrlNote}
                    onChange={(e) => setCtrlNote(e.target.value)}
                    placeholder={uc.notePlaceholder}
                    className="mt-2 w-full rounded-lg border border-white/[0.09] bg-[#181A20] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-white/25 focus:outline-none"
                  />
                </div>
              </div>

              {/* Save Controls Button */}
              <button
                type="button"
                disabled={ctrlSaving}
                onClick={handleSaveControls}
                className="btn-primary flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold disabled:opacity-45"
              >
                {ctrlSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{uc.saveControls}</span>
              </button>

              {/* 5. Instant Tactical Actions (Shuffle, Rotate Link, Copy Sub URL) */}
              <div className="space-y-3 border-t border-white/[0.08] pt-5">
                <div className="font-mono-tech text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  {uc.tacticalTitle}
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-400/20 bg-sky-400/[0.05] p-3.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-sky-200">{uc.freezeTitle}</div>
                    <div className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
                      {uc.freezeDesc}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={tacticalBusy !== null}
                    onClick={handleFreezeSingle}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-400/15 px-3 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-400/25 disabled:opacity-45"
                  >
                    {tacticalBusy === 'freeze' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : controlUser.paused_remaining_seconds != null ? (
                      <Play className="h-3.5 w-3.5" />
                    ) : (
                      <Snowflake className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {controlUser.paused_remaining_seconds != null
                        ? uc.resumeBtn
                        : uc.freezeBtn}
                    </span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#12141A] p-3.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">{uc.shuffleTitle}</div>
                    <div className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                      {uc.shuffleDesc}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={tacticalBusy !== null}
                    onClick={handleShuffleSingle}
                    className="btn-secondary inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium disabled:opacity-45"
                  >
                    {tacticalBusy === 'shuffle' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Shuffle className="h-3.5 w-3.5 text-[#2DD4BF]" />
                    )}
                    <span>{uc.shuffleBtn}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.05] p-3.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-amber-200">{uc.rotateTitle}</div>
                    <div className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
                      {uc.rotateDesc}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={tacticalBusy !== null}
                    onClick={handleRotateToken}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/12 px-3 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/20 disabled:opacity-45"
                  >
                    {tacticalBusy === 'rotate' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RotateCw className="h-3.5 w-3.5" />
                    )}
                    <span>{uc.rotateBtn}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopySubUrl(controlUser.sub_token)}
                    className="btn-secondary flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
                  >
                    {copiedSub ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-slate-300" />
                    )}
                    <span className="truncate">{copiedSub ? uc.subCopied : uc.copySubBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyWelcomeKit(controlUser)}
                    className="btn-secondary flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#2DD4BF]" />
                    <span className="truncate">{uc.welcomeKitBtn}</span>
                  </button>
                </div>
              </div>
            </div>
            )}
          </div>
        </div>
      )}

      {/* Instant Direct User Creation Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setCreateOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/[0.12] bg-[#181A20] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  {uc.createModalTitle}
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">{uc.createModalSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {createdResult ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-300">
                  {uc.createdTitle} ({createdResult.user_id})
                </div>

                <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#111216] p-4 font-mono-tech text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Code:</span>
                    <span dir="ltr" className="font-semibold text-[#2DD4BF]">
                      {createdResult.bound_code}
                    </span>
                  </div>
                  <div className="border-t border-white/[0.06] pt-2.5">
                    <div className="mb-1 text-[10px] text-slate-400">Encrypted Happ Link:</div>
                    <div dir="ltr" className="break-all rounded bg-[#181A20] p-2 text-[11px] text-white">
                      {createdResult.encrypted_happ_url}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(createdResult.encrypted_happ_url);
                      showToast(uc.subCopied);
                    }}
                    className="btn-secondary inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-xs font-medium"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Happ Link</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const kit = [
                        `NULLGATE VPN${createTier === 'vip' ? ' • VIP' : ''}`,
                        `ID: ${createdResult.user_id}`,
                        `Code: ${createdResult.bound_code}`,
                        `Portal: ${window.location.origin}/profile`,
                        `Happ Link: ${createdResult.encrypted_happ_url}`,
                      ].join('\n');
                      await navigator.clipboard.writeText(kit);
                      showToast(uc.welcomeKitCopied);
                    }}
                    className="btn-primary inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-xs font-semibold"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{uc.welcomeKitBtn}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: '1m', label: '1 Month (30d)' },
                      { id: '3m', label: '3 Months (90d)' },
                      { id: 'custom', label: 'Custom' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setCreatePlan(p.id)}
                      className={`cursor-pointer rounded-lg border py-2 text-xs font-medium ${
                        createPlan === p.id
                          ? 'border-[#2DD4BF]/50 bg-[#2DD4BF]/15 text-white'
                          : 'border-white/[0.08] bg-[#111216] text-slate-300'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {createPlan === 'custom' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-mono-tech mb-1 block text-[10px] text-slate-400">
                        {a.common.days}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={3650}
                        value={createDays}
                        onChange={(e) => setCreateDays(Math.max(0, Number(e.target.value) || 0))}
                        className="font-mono-tech w-full rounded-lg border border-white/[0.09] bg-[#111216] px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="font-mono-tech mb-1 block text-[10px] text-slate-400">
                        {a.common.hours}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={23}
                        value={createHours}
                        onChange={(e) => setCreateHours(Math.max(0, Number(e.target.value) || 0))}
                        className="font-mono-tech w-full rounded-lg border border-white/[0.09] bg-[#111216] px-3 py-2 text-xs text-white"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-white">{uc.quotaLabel}</span>
                    <span className="font-mono-tech font-bold text-[#2DD4BF]">
                      {createLimit} {uc.serversShort}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={150}
                    value={createLimit}
                    onChange={(e) => setCreateLimit(Number(e.target.value))}
                    className="h-1.5 w-full cursor-pointer accent-[#2DD4BF]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {TIER_OPTIONS.map((tOpt) => (
                    <button
                      key={tOpt}
                      type="button"
                      onClick={() => setCreateTier(tOpt)}
                      className={`cursor-pointer rounded-lg border py-2 text-[11px] font-semibold ${
                        createTier === tOpt
                          ? 'border-[#2DD4BF]/50 bg-[#2DD4BF]/15 text-white'
                          : 'border-white/[0.08] bg-[#111216] text-slate-300'
                      }`}
                    >
                      {tierLabel(tOpt)}
                    </button>
                  ))}
                </div>

                <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-white/[0.07] bg-[#111216] p-2.5">
                  {availableCountries.map((c) => {
                    const active = createCountries.includes(c.country_code);
                    return (
                      <button
                        key={c.country_code}
                        type="button"
                        onClick={() => toggleCountryInList(c.country_code, setCreateCountries)}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] ${
                          active
                            ? 'border-[#2DD4BF]/50 bg-[#2DD4BF]/15 text-white'
                            : 'border-white/[0.08] bg-[#181A20] text-slate-300'
                        }`}
                      >
                        <CountryFlag code={c.country_code} name={c.country_name} size="xs" />
                        <span>{c.country_name}</span>
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  maxLength={280}
                  value={createBanner}
                  onChange={(e) => setCreateBanner(e.target.value)}
                  placeholder={uc.bannerPlaceholder}
                  className="w-full rounded-lg border border-white/[0.09] bg-[#111216] px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                />

                <input
                  type="text"
                  maxLength={500}
                  value={createNote}
                  onChange={(e) => setCreateNote(e.target.value)}
                  placeholder={uc.notePlaceholder}
                  className="w-full rounded-lg border border-white/[0.09] bg-[#111216] px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                />

                <button
                  type="button"
                  disabled={createSaving}
                  onClick={handleCreateDirectUser}
                  className="btn-primary flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-45"
                >
                  {createSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{uc.createSubmitBtn}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Two-Pane Executive Bulk Command Studio Modal (Linear / Stripe Grade) */}
      {bulkOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
          onClick={() => setBulkOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#161820] shadow-[0_36px_90px_-20px_rgba(0,0,0,0.95)]"
          >
            {/* Flush Studio Header */}
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] bg-[#1B1E27] px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-[#12141B] text-[#2DD4BF]">
                  <SlidersHorizontal className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-semibold text-white sm:text-base">
                    {uc.bulkModalTitle}
                  </h3>
                  <p className="text-[11px] text-slate-400">{uc.bulkTargetLabel}</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#2DD4BF]/30 bg-[#2DD4BF]/10 px-2.5 py-1 text-xs font-semibold text-[#5EEAD4]">
                  <Users className="h-3.5 w-3.5" />
                  <span dir="ltr" className="font-mono-tech">
                    {bulkAffectedCount}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setBulkOpen(false)}
                  className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Split Two-Pane Body */}
            <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-12 md:overflow-hidden">
              {/* Vertical Categorized Command Rail */}
              <div className="border-b border-white/[0.08] bg-[#13151C] p-3 md:col-span-4 md:overflow-y-auto md:border-e md:border-b-0">
                <div className="flex gap-1.5 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0">
                  {(
                    [
                      { id: 'broadcast_chat', label: uc.dockBroadcast, icon: Send, tone: 'teal' },
                      { id: 'set_announce', label: uc.dockBanner, icon: Megaphone, tone: 'teal' },
                      { id: 'set_server_limit', label: uc.dockQuota, icon: Server, tone: 'neutral' },
                      { id: 'adjust_duration', label: uc.dockTime, icon: Clock, tone: 'neutral' },
                      { id: 'set_tier', label: uc.dockTier, icon: Crown, tone: 'amber' },
                      { id: 'shuffle_nodes', label: uc.dockShuffle, icon: Shuffle, tone: 'neutral' },
                      { id: 'freeze', label: `${uc.dockFreeze} / ${uc.dockUnfreeze}`, icon: Snowflake, tone: 'sky' },
                      { id: 'ban', label: `${uc.dockBan} / ${uc.dockUnban}`, icon: Ban, tone: 'amber' },
                      { id: 'delete', label: uc.dockDelete, icon: Trash2, tone: 'rose' },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      bulkAction === item.id ||
                      (item.id === 'freeze' && bulkAction === 'unfreeze') ||
                      (item.id === 'ban' && bulkAction === 'unban');
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setBulkAction(item.id)}
                        className={`relative flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-start text-xs font-medium transition md:w-full ${
                          isActive
                            ? item.tone === 'rose'
                              ? 'bg-rose-500/15 text-rose-200 ring-1 ring-rose-500/35'
                              : 'bg-white/[0.08] text-white ring-1 ring-white/[0.12]'
                            : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                        }`}
                      >
                        {isActive && (
                          <span
                            className={`hidden md:block absolute inset-y-2 start-0 w-[3px] rounded-full ${
                              item.tone === 'rose' ? 'bg-rose-400' : 'bg-[#2DD4BF]'
                            }`}
                          />
                        )}
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isActive
                              ? item.tone === 'rose'
                                ? 'text-rose-400'
                                : item.tone === 'amber'
                                  ? 'text-amber-300'
                                  : item.tone === 'sky'
                                    ? 'text-sky-300'
                                    : 'text-[#2DD4BF]'
                              : 'text-slate-500'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clean Executive Workspace Pane */}
              <div className="flex flex-col gap-5 p-5 md:col-span-8 md:overflow-y-auto">
                {/* Compact Audience Segmented Bar with Live Counts */}
                <div>
                  <div className="mb-2 text-[11px] font-medium text-slate-400">
                    {uc.bulkTargetLabel}
                  </div>
                  <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/[0.08] bg-[#111319] p-1.5">
                    {selectedIds.size > 0 && (
                      <button
                        type="button"
                        onClick={() => setBulkScope('selected')}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                          bulkScope === 'selected'
                            ? 'bg-[#2DD4BF]/18 text-[#5EEAD4] ring-1 ring-[#2DD4BF]/35'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <span>{uc.scopeSelected(selectedIds.size)}</span>
                      </button>
                    )}
                    {(
                      [
                        { id: 'all', label: uc.scopeAll, count: bulkScopeCounts.all },
                        { id: 'active', label: uc.scopeActive, count: bulkScopeCounts.active },
                        { id: 'expired', label: uc.scopeExpired, count: bulkScopeCounts.expired },
                        { id: 'vip', label: uc.scopeVip, count: bulkScopeCounts.vip },
                      ] as const
                    ).map((sc) => (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => setBulkScope(sc.id)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                          bulkScope === sc.id
                            ? 'bg-white/[0.1] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <span>{sc.label}</span>
                        <span
                          dir="ltr"
                          className="font-mono-tech rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-slate-300"
                        >
                          {sc.count}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Workspace Content Area */}
                <div className="flex-1 space-y-4">
                  {bulkAction === 'broadcast_chat' && (
                    <div className="space-y-3">
                      <textarea
                        rows={5}
                        maxLength={2000}
                        value={bulkMessage}
                        onChange={(e) => setBulkMessage(e.target.value)}
                        placeholder={uc.bulkChatPlaceholder}
                        className="w-full resize-none rounded-xl border border-white/[0.1] bg-[#111319] px-4 py-3 text-xs leading-relaxed text-white placeholder:text-zinc-500 focus:border-[#2DD4BF]/50 focus:outline-none"
                      />
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>{uc.bulkChatHint}</span>
                        <span dir="ltr" className="font-mono-tech text-[10px] text-slate-500">
                          {bulkMessage.length}/2000
                        </span>
                      </div>
                    </div>
                  )}

                  {bulkAction === 'set_announce' && (
                    <div className="space-y-3.5">
                      <textarea
                        rows={3}
                        maxLength={280}
                        value={bulkBanner}
                        onChange={(e) => setBulkBanner(e.target.value)}
                        placeholder={uc.bulkBannerPlaceholder}
                        className="w-full resize-none rounded-xl border border-white/[0.1] bg-[#111319] px-4 py-3 text-xs leading-relaxed text-white placeholder:text-zinc-500 focus:border-[#2DD4BF]/50 focus:outline-none"
                      />
                      {/* Realistic Happ App Banner Preview */}
                      <div className="overflow-hidden rounded-xl border border-white/[0.09] bg-[#151829]">
                        <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#1B1F36] px-3.5 py-2 text-[10px] text-slate-400">
                          <span className="font-semibold text-white">NULLGATE VPN</span>
                          <span>{uc.bannerPreviewLabel}</span>
                        </div>
                        <div className="px-4 py-3 text-center text-xs leading-relaxed text-slate-200">
                          {bulkBanner.trim() || uc.bannerDefaultPreview}
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-400">{uc.bulkBannerHint}</p>
                    </div>
                  )}

                  {bulkAction === 'set_server_limit' && (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-white/[0.08] bg-[#111319] p-4">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-slate-300">
                            {uc.quotaLabel}
                          </span>
                          <span
                            dir="ltr"
                            className="font-mono-tech text-xl font-bold text-[#2DD4BF]"
                          >
                            {bulkLimit} {uc.serversShort}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={150}
                          value={bulkLimit}
                          onChange={(e) => setBulkLimit(Number(e.target.value))}
                          className="mt-3 h-1.5 w-full cursor-pointer accent-[#2DD4BF]"
                        />
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {QUOTA_PRESETS.map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => setBulkLimit(n)}
                              className={`font-mono-tech cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                                bulkLimit === n
                                  ? 'border-[#2DD4BF]/50 bg-[#2DD4BF]/15 text-[#5EEAD4]'
                                  : 'border-white/[0.08] bg-[#181A22] text-slate-300 hover:border-white/20'
                              }`}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      </div>

                      <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/[0.07] bg-[#111319] px-3.5 py-2.5 text-xs text-slate-200">
                        <input
                          type="checkbox"
                          checked={bulkUpdateCountries}
                          onChange={(e) => setBulkUpdateCountries(e.target.checked)}
                          className="accent-[#2DD4BF]"
                        />
                        <span>{uc.bulkQuotaUpdateCountries}</span>
                      </label>

                      {bulkUpdateCountries && (
                        <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-white/[0.08] bg-[#111319] p-3">
                          {availableCountries.map((c) => {
                            const active = bulkCountries.includes(c.country_code);
                            return (
                              <button
                                key={c.country_code}
                                type="button"
                                onClick={() => toggleCountryInList(c.country_code, setBulkCountries)}
                                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] transition ${
                                  active
                                    ? 'border-[#2DD4BF]/55 bg-[#2DD4BF]/15 text-white'
                                    : 'border-white/[0.08] bg-[#181A22] text-slate-300 hover:border-white/20'
                                }`}
                              >
                                <CountryFlag code={c.country_code} name={c.country_name} size="xs" />
                                <span>{c.country_name}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {bulkAction === 'adjust_duration' && (
                    <div className="space-y-4">
                      {/* Segmented Add / Subtract / Set */}
                      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/[0.08] bg-[#111319] p-1">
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
                            onClick={() => setBulkDurMode(m.id)}
                            className={`cursor-pointer rounded-lg py-2 text-xs font-semibold transition ${
                              bulkDurMode === m.id
                                ? 'bg-white/[0.12] text-white'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>

                      {/* 1-Click Gift Presets */}
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: '+1d', d: 1, h: 0 },
                          { label: '+3d', d: 3, h: 0 },
                          { label: '+7d', d: 7, h: 0 },
                          { label: '+14d', d: 14, h: 0 },
                          { label: '+30d', d: 30, h: 0 },
                          { label: '+90d', d: 90, h: 0 },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              setBulkDays(preset.d);
                              setBulkHours(preset.h);
                              setBulkMinutes(0);
                            }}
                            dir="ltr"
                            className={`font-mono-tech cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                              bulkDays === preset.d && bulkHours === 0 && bulkMinutes === 0
                                ? 'border-[#2DD4BF]/50 bg-[#2DD4BF]/15 text-[#5EEAD4]'
                                : 'border-white/[0.08] bg-[#111319] text-slate-300 hover:border-white/20'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-3 gap-2.5">
                        {[
                          { label: a.common.days, val: bulkDays, set: setBulkDays },
                          { label: a.common.hours, val: bulkHours, set: setBulkHours },
                          { label: a.common.minutes, val: bulkMinutes, set: setBulkMinutes },
                        ].map((f) => (
                          <div
                            key={f.label}
                            className="rounded-xl border border-white/[0.08] bg-[#111319] p-3"
                          >
                            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">
                              {f.label}
                            </label>
                            <input
                              type="number"
                              dir="ltr"
                              min={0}
                              max={3650}
                              value={f.val}
                              onChange={(e) => f.set(Math.max(0, Number(e.target.value) || 0))}
                              className="font-mono-tech w-full bg-transparent text-lg font-semibold text-white focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {bulkAction === 'set_tier' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {(
                        [
                          { id: 'standard', icon: ShieldCheck, accent: 'text-slate-300' },
                          { id: 'vip', icon: Crown, accent: 'text-amber-300' },
                          { id: 'trial', icon: Sparkles, accent: 'text-sky-300' },
                          { id: 'reseller', icon: Users, accent: 'text-purple-300' },
                        ] as const
                      ).map((tItem) => {
                        const TIcon = tItem.icon;
                        const active = bulkTier === tItem.id;
                        return (
                          <button
                            key={tItem.id}
                            type="button"
                            onClick={() => setBulkTier(tItem.id)}
                            className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-start transition ${
                              active
                                ? 'border-[#2DD4BF]/50 bg-[#2DD4BF]/12 text-white'
                                : 'border-white/[0.08] bg-[#111319] text-slate-300 hover:border-white/20'
                            }`}
                          >
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#181B24]">
                              <TIcon className={`h-4 w-4 ${tItem.accent}`} />
                            </div>
                            <span className="text-xs font-semibold">{tierLabel(tItem.id)}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {bulkAction === 'shuffle_nodes' && (
                    <div className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-[#111319] p-4">
                      <Shuffle className="mt-0.5 h-5 w-5 shrink-0 text-[#2DD4BF]" />
                      <div>
                        <div className="text-xs font-semibold text-white">{uc.shuffleTitle}</div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {uc.shuffleDesc}
                        </p>
                      </div>
                    </div>
                  )}

                  {(bulkAction === 'freeze' || bulkAction === 'unfreeze') && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setBulkAction('freeze')}
                          className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border py-3 text-xs font-semibold transition ${
                            bulkAction === 'freeze'
                              ? 'border-sky-400/50 bg-sky-400/15 text-sky-200'
                              : 'border-white/[0.08] bg-[#111319] text-slate-300'
                          }`}
                        >
                          <Snowflake className="h-4 w-4" />
                          <span>{uc.dockFreeze}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setBulkAction('unfreeze')}
                          className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border py-3 text-xs font-semibold transition ${
                            bulkAction === 'unfreeze'
                              ? 'border-emerald-400/50 bg-emerald-400/15 text-emerald-200'
                              : 'border-white/[0.08] bg-[#111319] text-slate-300'
                          }`}
                        >
                          <Play className="h-4 w-4" />
                          <span>{uc.dockUnfreeze}</span>
                        </button>
                      </div>
                      <p className="rounded-xl border border-white/[0.07] bg-[#111319] p-3.5 text-xs leading-relaxed text-slate-300">
                        {uc.freezeDesc}
                      </p>
                    </div>
                  )}

                  {(bulkAction === 'ban' || bulkAction === 'unban') && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setBulkAction('ban')}
                          className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border py-3 text-xs font-semibold transition ${
                            bulkAction === 'ban'
                              ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                              : 'border-white/[0.08] bg-[#111319] text-slate-300'
                          }`}
                        >
                          <Ban className="h-4 w-4" />
                          <span>{uc.dockBan}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setBulkAction('unban')}
                          className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border py-3 text-xs font-semibold transition ${
                            bulkAction === 'unban'
                              ? 'border-emerald-400/50 bg-emerald-400/15 text-emerald-200'
                              : 'border-white/[0.08] bg-[#111319] text-slate-300'
                          }`}
                        >
                          <ShieldCheck className="h-4 w-4" />
                          <span>{uc.dockUnban}</span>
                        </button>
                      </div>
                      {bulkAction === 'ban' ? (
                        <input
                          type="text"
                          value={bulkBanReason}
                          onChange={(e) => setBulkBanReason(e.target.value)}
                          placeholder={a.users.banReasonPlaceholder}
                          className="w-full rounded-xl border border-white/[0.1] bg-[#111319] px-4 py-3 text-xs text-white placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
                        />
                      ) : (
                        <p className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
                          {a.users.unbanDesc}
                        </p>
                      )}
                    </div>
                  )}

                  {bulkAction === 'delete' && (
                    <div className="flex items-start gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4">
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                      <p className="text-xs leading-relaxed text-rose-200">{uc.bulkDeleteWarn}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Flush Studio Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-white/[0.08] bg-[#1B1E27] px-5 py-3.5">
              <span className="text-xs text-slate-400">
                {uc.selectedCount(bulkAffectedCount)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBulkOpen(false)}
                  className="btn-secondary cursor-pointer rounded-xl px-4 py-2 text-xs font-medium"
                >
                  {a.common.cancel}
                </button>
                <button
                  type="button"
                  disabled={
                    bulkSaving ||
                    bulkAffectedCount === 0 ||
                    (bulkAction === 'broadcast_chat' && !bulkMessage.trim())
                  }
                  onClick={handleExecuteBulk}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2 text-xs font-semibold transition disabled:opacity-40 ${
                    bulkAction === 'delete'
                      ? 'bg-rose-600 text-white hover:bg-rose-500'
                      : 'btn-primary'
                  }`}
                >
                  {bulkSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{uc.bulkConfirmExecute}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 1-on-1 Live Chat Slide-over Drawer */}
      {chatUser && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
          onClick={() => setChatUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col border-s border-white/[0.09] bg-[#181A20] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#1D2028] px-5 py-4">
              <div>
                <div className="font-display text-sm font-semibold text-white">
                  {a.users.chatHeader} •{' '}
                  <span dir="ltr" className="font-mono-tech text-[#2DD4BF]">
                    {chatUser.id}
                  </span>
                </div>
                <div className="font-mono-tech mt-0.5 text-[11px] text-slate-400">
                  {chatUser.bound_code ? `${chatUser.bound_code} • ` : ''}
                  {a.users.chatPolls}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChatUser(null)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.05] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div ref={chatBoxRef} className="flex-1 space-y-3 overflow-y-auto p-5">
              {chatLoading ? (
                <div className="flex h-full items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-slate-300" />
                </div>
              ) : chatMessages.length === 0 ? (
                <p className="py-12 text-center text-xs text-slate-400">{a.users.chatEmpty}</p>
              ) : (
                chatMessages.map((m) => {
                  const isAdmin = m.sender === 'admin';
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}
                    >
                      <span className="font-mono-tech mb-1 text-[10px] text-slate-400">
                        {isAdmin ? a.users.chatAdmin : chatUser.id} • {formatDateTime(m.created_at)}
                      </span>
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed break-words ${
                          isAdmin
                            ? 'rounded-ee-sm border border-white/[0.12] bg-[#141923] text-white'
                            : 'rounded-es-sm border border-white/[0.08] bg-[#111216] text-zinc-200'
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
              className="flex items-center gap-2 border-t border-white/[0.08] bg-[#1D2028] p-3.5"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={a.users.chatPlaceholder}
                className="flex-1 rounded-lg border border-white/[0.09] bg-[#111216] px-3.5 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-white/25 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatInput.trim()}
                className="btn-primary inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold disabled:opacity-45"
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
            className="relative w-full max-w-md overflow-hidden rounded-2xl border border-white/[0.12] bg-[#181A20] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  {a.users.timeTitle}
                </h3>
                <p dir="ltr" className="font-mono-tech mt-0.5 text-xs text-[#2DD4BF]">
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
              <div className="font-mono-tech mb-2 text-[10px] tracking-[0.12em] text-slate-400 uppercase">
                {a.users.quickRenew}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={durSaving}
                  onClick={() => handleQuickRenew('1m')}
                  className="btn-secondary cursor-pointer rounded-lg px-3 py-2 text-xs font-medium"
                >
                  {a.users.renew1m}
                </button>
                <button
                  type="button"
                  disabled={durSaving}
                  onClick={() => handleQuickRenew('3m')}
                  className="btn-secondary cursor-pointer rounded-lg px-3 py-2 text-xs font-medium"
                >
                  {a.users.renew3m}
                </button>
              </div>
            </div>

            <div className="mt-5 border-t border-white/[0.08] pt-4">
              <div className="font-mono-tech mb-2 text-[10px] tracking-[0.12em] text-slate-400 uppercase">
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
                    className={`cursor-pointer rounded-lg py-2 text-xs font-medium transition ${
                      durMode === m.id
                        ? 'border border-white/25 bg-white/[0.1] text-white'
                        : 'border border-white/[0.08] bg-[#111216] text-slate-300 hover:text-zinc-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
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
                      className="font-mono-tech w-full rounded-lg border border-white/[0.09] bg-[#111216] px-3 py-2 text-sm text-white focus:border-white/25 focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              {previewNewExpiry !== null && (
                <div className="font-mono-tech mt-4 rounded-lg border border-white/[0.08] bg-[#111216] px-3.5 py-2.5 text-[11px] text-slate-300">
                  {a.users.newExpiry}:{' '}
                  <span className="font-semibold text-white">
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
                className="btn-primary mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold disabled:opacity-45"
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
            className="w-full max-w-sm rounded-2xl border border-white/[0.11] bg-[#181A20] p-6 shadow-2xl"
          >
            <h3 className="font-display text-base font-semibold text-white">
              {banUser.is_banned === 1 ? a.users.unbanTitle : a.users.banTitle}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              {banUser.is_banned === 1 ? a.users.unbanDesc : a.users.banDesc}
            </p>
            {banUser.is_banned !== 1 && (
              <input
                type="text"
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder={a.users.banReasonPlaceholder}
                className="mt-4 w-full rounded-lg border border-white/[0.09] bg-[#111216] px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:border-white/25 focus:outline-none"
              />
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBanUser(null)}
                className="btn-secondary cursor-pointer rounded-lg px-3.5 py-2 text-xs font-medium"
              >
                {a.common.cancel}
              </button>
              <button
                type="button"
                disabled={banSaving}
                onClick={handleConfirmBan}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                  banUser.is_banned === 1
                    ? 'bg-emerald-500 text-[#111216] hover:bg-emerald-400'
                    : 'bg-amber-500 text-[#111216] hover:bg-amber-400'
                }`}
              >
                {banSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{banUser.is_banned === 1 ? a.users.confirmUnban : a.users.confirmBan}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setDeleteUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-rose-500/30 bg-[#181A20] p-6 shadow-2xl"
          >
            <h3 className="font-display text-base font-semibold text-rose-200">
              {a.users.deleteTitle}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              <strong dir="ltr" className="font-mono-tech text-white">
                {deleteUser.id}
              </strong>{' '}
              : {a.users.deleteDesc}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteUser(null)}
                className="btn-secondary cursor-pointer rounded-lg px-3.5 py-2 text-xs font-medium"
              >
                {a.common.cancel}
              </button>
              <button
                type="button"
                disabled={deleteSaving}
                onClick={handleConfirmDelete}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                {deleteSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{a.users.confirmDelete}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
