import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GitBranch,
  KeyRound,
  Loader2,
  LogOut,
  Menu,
  Play,
  Server,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { adminApi } from '../../lib/adminApi';
import { useI18n } from '../../lib/i18n';
import { useAdminT } from '../../lib/locales/adminDict';

interface SidebarCounts {
  users: number;
  unreadChats: number;
  availableCodes: number;
  activeServers: number;
}

export function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, dir } = useI18n();
  const a = useAdminT();

  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanNotice, setScanNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [counts, setCounts] = useState<SidebarCounts>({
    users: 0,
    unreadChats: 0,
    availableCodes: 0,
    activeServers: 0,
  });

  const refreshCounts = useCallback(async () => {
    try {
      const [usersRes, unreadRes, codesRes, serversRes] = await Promise.all([
        adminApi.getUsers().catch(() => null),
        adminApi.getUnreadChats().catch(() => null),
        adminApi.getCodes().catch(() => null),
        adminApi.getServers().catch(() => null),
      ]);
      setCounts({
        users: usersRes?.users.length ?? 0,
        unreadChats: unreadRes?.total_unread ?? 0,
        availableCodes: codesRes?.counts.available ?? 0,
        activeServers: serversRes?.count ?? 0,
      });
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => {
    adminApi
      .me()
      .then((ok) => {
        if (!ok) {
          navigate('/admin/login', { replace: true });
        } else {
          setAuthorized(true);
          refreshCounts();
        }
      })
      .catch(() => navigate('/admin/login', { replace: true }));
  }, [navigate, refreshCounts]);

  useEffect(() => {
    if (!authorized) return;
    const id = window.setInterval(refreshCounts, 6000);
    return () => window.clearInterval(id);
  }, [authorized, refreshCounts]);

  const handleRunScanner = async () => {
    if (scanning) return;
    setScanning(true);
    setScanNotice(null);
    try {
      const res = await adminApi.triggerScan();
      setScanNotice({ ok: true, text: res.message || 'Live scan dispatched!' });
    } catch (err) {
      setScanNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to trigger scan',
      });
    } finally {
      setScanning(false);
      window.setTimeout(() => setScanNotice(null), 7000);
    }
  };

  const handleLogout = async () => {
    await adminApi.logout();
    navigate('/admin/login', { replace: true });
  };

  if (authorized === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#040609] text-slate-400">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-[#00E5FF]" />
          <span className="font-mono-tech text-xs tracking-wider">{t.admin.verifying}</span>
        </div>
      </div>
    );
  }

  const navItems = [
    {
      to: '/admin/users',
      label: t.admin.navUsers,
      icon: Users,
      badge: counts.unreadChats > 0 ? counts.unreadChats : counts.users,
      badgeUrgent: counts.unreadChats > 0,
    },
    {
      to: '/admin/codes',
      label: t.admin.navCodes,
      icon: KeyRound,
      badge: counts.availableCodes,
      badgeUrgent: false,
    },
    {
      to: '/admin/sources',
      label: t.admin.navSources,
      icon: GitBranch,
      badge: null,
      badgeUrgent: false,
    },
    {
      to: '/admin/servers',
      label: t.admin.navServers,
      icon: Server,
      badge: counts.activeServers,
      badgeUrgent: false,
    },
    {
      to: '/admin/settings',
      label: t.admin.navSettings,
      icon: Settings,
      badge: null,
      badgeUrgent: false,
    },
  ];

  const activeNav = navItems.find((item) => location.pathname.startsWith(item.to));

  const renderSidebarContent = (isMobile = false) => {
    const showLabels = isMobile || !collapsed;
    return (
      <div className="flex h-full flex-col justify-between bg-gradient-to-b from-[#080D16] via-[#060910] to-[#05070C] text-slate-200">
        <div>
          {/* Brand Identity Header */}
          <div className="flex items-center justify-between border-b border-white/8 px-4 py-4">
            <Link to="/admin/users" className="flex items-center gap-2.5 overflow-hidden">
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/25 bg-[#00E5FF]/[0.07]">
                <img
                  src="/icons/logo.png"
                  alt="NULLGATE"
                  className="h-7 w-7 object-contain"
                />
                <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full bg-[#10B981] ring-2 ring-[#070B12]" />
              </div>
              {showLabels && (
                <div className="min-w-0">
                  <div dir="ltr" className="font-mono-tech truncate text-xs font-bold tracking-[0.14em] text-white">
                    NULLGATE <span className="text-[#00E5FF]">// CMD</span>
                  </div>
                  <div className="font-mono-tech truncate text-[10px] text-slate-500">
                    {t.admin.vaultSubtitle}
                  </div>
                </div>
              )}
            </Link>

            {isMobile ? (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCollapsed((v) => !v)}
                aria-label="Collapse sidebar"
                className="hidden cursor-pointer rounded-lg p-1.5 text-slate-500 transition hover:bg-white/5 hover:text-white lg:inline-flex"
              >
                {collapsed ? (
                  <ChevronRight className={`h-4 w-4 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
                ) : (
                  <ChevronLeft className={`h-4 w-4 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
                )}
              </button>
            )}
          </div>

          {/* Primary Tactical Action: Run Scanner */}
          <div className="border-b border-white/8 p-3.5">
            <button
              type="button"
              onClick={handleRunScanner}
              disabled={scanning}
              title={t.admin.runScanner}
              className="btn-arctic flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-60"
            >
              {scanning ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5 shrink-0 fill-current" />
              )}
              {showLabels && <span>{scanning ? t.admin.dispatching : t.admin.runScanner}</span>}
            </button>
            {scanNotice && showLabels && (
              <div
                className={`mt-2.5 rounded-xl border px-3 py-2 text-[11px] leading-snug ${
                  scanNotice.ok
                    ? 'border-[#10B981]/35 bg-[#10B981]/12 text-[#6ee7b7]'
                    : 'border-rose-500/35 bg-rose-500/12 text-rose-200'
                }`}
              >
                {scanNotice.text}
              </div>
            )}
          </div>

          {/* Navigation Links with Neon Active Rail */}
          <nav className="space-y-1 p-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `group relative flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-medium transition ${
                      isActive
                        ? 'border border-[#00E5FF]/30 bg-gradient-to-r from-[#00E5FF]/15 via-[#00E5FF]/[0.07] to-transparent text-white shadow-[inset_0_1px_0_rgba(0,229,255,0.22)]'
                        : 'border border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span className="absolute inset-y-2 start-0 w-1 rounded-full bg-[#00E5FF] shadow-[0_0_10px_#00E5FF]" />
                      )}
                      <span className="flex items-center gap-2.5 overflow-hidden ps-1">
                        <Icon
                          className={`h-4 w-4 shrink-0 transition ${
                            isActive ? 'text-[#00E5FF]' : 'text-slate-500 group-hover:text-[#00E5FF]'
                          }`}
                        />
                        {showLabels && <span className="truncate">{item.label}</span>}
                      </span>

                      {showLabels && item.badge !== null && (
                        <span
                          className={`font-mono-tech inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            item.badgeUrgent
                              ? 'animate-pulse bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/45'
                              : isActive
                                ? 'bg-[#00E5FF]/20 text-[#00E5FF]'
                                : 'bg-white/[0.06] text-slate-400'
                          }`}
                        >
                          {item.badgeUrgent && (
                            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                          )}
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Footer System Bar */}
        <div className="space-y-1 border-t border-white/8 p-3">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-slate-400 transition hover:bg-white/[0.04] hover:text-white"
          >
            <ExternalLink className="h-4 w-4 shrink-0 text-slate-500" />
            {showLabels && <span>{t.admin.publicSite}</span>}
          </a>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-slate-400 transition hover:bg-rose-500/12 hover:text-rose-300"
          >
            <LogOut className="h-4 w-4 shrink-0 text-slate-500" />
            {showLabels && <span>{t.admin.signOut}</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-[#040609] text-slate-100">
      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden shrink-0 border-e border-white/8 transition-all duration-200 lg:block ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/75 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="h-full w-72 border-e border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Operations Viewport */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Zero-blur subtle top ambient radial sheen (60fps) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-72"
          style={{
            background:
              'radial-gradient(ellipse 65% 70% at 50% 0%, rgba(0, 229, 255, 0.08) 0%, rgba(5, 7, 10, 0) 75%)',
          }}
        />

        {/* Elevated Telemetry Top Bar */}
        <header className="glass-nav sticky top-0 z-30 flex items-center justify-between border-x-0 border-t-0 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 overflow-hidden">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] p-2 text-slate-300 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 overflow-hidden">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-1 text-[10px] font-semibold text-[#10B981]">
                <Activity className="h-3.5 w-3.5" />
                <span className="font-mono-tech hidden sm:inline">{a.common.edgeLive}</span>
              </span>
              {activeNav && (
                <>
                  <span className="text-slate-600">/</span>
                  <span className="font-display truncate text-xs font-semibold text-white sm:text-sm">
                    {activeNav.label}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {counts.unreadChats > 0 && (
              <Link
                to="/admin/users"
                className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-[11px] font-bold text-rose-300"
              >
                <span className="h-2 w-2 animate-ping rounded-full bg-rose-400" />
                <span>
                  {counts.unreadChats} {t.admin.unreadChat}
                </span>
              </Link>
            )}
            <span className="font-mono-tech hidden items-center gap-1.5 rounded-full border border-[#00E5FF]/25 bg-[#00E5FF]/10 px-3 py-1 text-[11px] font-semibold text-[#00E5FF] md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[#00E5FF]" />
              {counts.activeServers} {t.admin.verifiedNodes}
            </span>
            <LanguageSwitcher />
          </div>
        </header>

        <main className="relative flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <Outlet context={{ refreshCounts }} />
          </div>
        </main>
      </div>
    </div>
  );
}
