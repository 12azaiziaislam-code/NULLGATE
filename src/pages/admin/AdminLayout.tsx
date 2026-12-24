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
      <div className="flex min-h-screen items-center justify-center bg-[#111216] text-slate-300">
        <div className="flex items-center gap-2.5 text-xs">
          <Loader2 className="h-4 w-4 animate-spin text-[#2DD4BF]" />
          <span className="font-mono-tech tracking-wider">{t.admin.verifying}</span>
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
      <div className="flex h-full flex-col justify-between bg-[#14161B] text-zinc-200">
        <div>
          {/* Flush Brand Identity Header */}
          <div className="flex h-16 items-center justify-between border-b border-white/[0.08] px-4">
            <Link to="/admin/users" className="flex items-center gap-2.5 overflow-hidden">
              <div className="relative flex h-8 w-8 shrink-0 items-center justify-center">
                <img
                  src="/icons/logo.png"
                  alt="NULLGATE"
                  className="h-7 w-7 object-contain"
                />
                <span className="absolute right-0 bottom-0 h-2 w-2 rounded-full bg-[#10B981] ring-2 ring-[#14161B]" />
              </div>
              {showLabels && (
                <div className="min-w-0">
                  <div
                    dir="ltr"
                    className="font-display truncate text-[13px] font-semibold tracking-[0.15em] text-white"
                  >
                    NULLGATE <span className="font-mono-tech font-normal text-[#2DD4BF]/80">// CMD</span>
                  </div>
                  <div className="truncate text-[10px] text-slate-400">
                    {t.admin.vaultSubtitle}
                  </div>
                </div>
              )}
            </Link>

            {isMobile ? (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.05] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCollapsed((v) => !v)}
                aria-label="Collapse sidebar"
                className="hidden cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.05] hover:text-white lg:inline-flex"
              >
                {collapsed ? (
                  <ChevronRight className={`h-4 w-4 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
                ) : (
                  <ChevronLeft className={`h-4 w-4 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
                )}
              </button>
            )}
          </div>

          {/* Sleek Portal-Accent Tactical Action: Run Scanner */}
          <div className="border-b border-white/[0.08] p-3">
            <button
              type="button"
              onClick={handleRunScanner}
              disabled={scanning}
              title={t.admin.runScanner}
              className="btn-tactical flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-55"
            >
              {scanning ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#2DD4BF]" />
              ) : (
                <Play className="h-3.5 w-3.5 shrink-0 fill-[#2DD4BF] text-[#2DD4BF]" />
              )}
              {showLabels && <span>{scanning ? t.admin.dispatching : t.admin.runScanner}</span>}
            </button>

            {scanNotice && showLabels && (
              <div
                className={`mt-2.5 rounded-lg border px-3 py-2 text-[11px] leading-snug ${
                  scanNotice.ok
                    ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#6ee7b7]'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                }`}
              >
                {scanNotice.text}
              </div>
            )}
          </div>

          {/* Crisp Navigation */}
          <nav className="space-y-1 p-2.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `group relative flex items-center justify-between rounded-lg px-2.5 py-2.5 text-[13px] font-medium transition ${
                      isActive
                        ? 'bg-white/[0.075] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                        : 'text-slate-300 hover:bg-white/[0.035] hover:text-zinc-100'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span className="absolute inset-y-2 start-0 w-[2.5px] rounded-full bg-gradient-to-b from-[#2DD4BF] to-[#10B981]" />
                      )}
                      <span className="flex items-center gap-2.5 overflow-hidden ps-1">
                        <Icon
                          className={`h-4 w-4 shrink-0 transition ${
                            isActive ? 'text-[#2DD4BF]' : 'text-slate-400 group-hover:text-slate-200'
                          }`}
                        />
                        {showLabels && <span className="truncate">{item.label}</span>}
                      </span>

                      {showLabels && item.badge !== null && (
                        <span
                          className={`font-mono-tech inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            item.badgeUrgent
                              ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/35'
                              : isActive
                                ? 'bg-[#2DD4BF]/15 text-[#5EEAD4] ring-1 ring-[#2DD4BF]/25'
                                : 'bg-white/[0.045] text-slate-300'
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
        <div className="space-y-0.5 border-t border-white/[0.08] p-2.5">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-slate-300 transition hover:bg-white/[0.04] hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            {showLabels && <span>{t.admin.publicSite}</span>}
          </a>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-slate-300 transition hover:bg-rose-500/10 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            {showLabels && <span>{t.admin.signOut}</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-[#111216] text-zinc-100">
      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden shrink-0 border-e border-white/[0.08] transition-all duration-200 lg:block ${
          collapsed ? 'w-[68px]' : 'w-60'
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
            className="h-full w-64 border-e border-white/[0.08]"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Operations Viewport */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Atmospheric zero-blur top horizon glow */}
        <div
          aria-hidden="true"
          className="ambient-horizon pointer-events-none absolute inset-x-0 top-0 h-[380px]"
        />

        {/* Flush Studio Telemetry Top Bar */}
        <header className="studio-header sticky top-0 z-30 flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 overflow-hidden">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.04] p-2 text-slate-200 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2.5 overflow-hidden text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#10B981]/25 bg-[#10B981]/10 px-2 py-1 text-[#6ee7b7]">
                <Activity className="h-3.5 w-3.5" />
                <span className="font-mono-tech hidden text-[10px] font-semibold sm:inline">
                  {a.common.edgeLive}
                </span>
              </span>
              {activeNav && (
                <>
                  <span className="text-zinc-700">/</span>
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
                className="font-mono-tech inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/12 px-2.5 py-1 text-[11px] font-semibold text-rose-300"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                <span>
                  {counts.unreadChats} {t.admin.unreadChat}
                </span>
              </Link>
            )}

            <span className="font-mono-tech hidden items-center gap-2 rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-zinc-200 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
              <span>
                {counts.activeServers} {t.admin.verifiedNodes}
              </span>
            </span>

            <LanguageSwitcher />
          </div>
        </header>

        <main className="relative flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-7xl">
            <Outlet context={{ refreshCounts }} />
          </div>
        </main>
      </div>
    </div>
  );
}
