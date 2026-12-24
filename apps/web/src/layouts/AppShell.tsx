import React, { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Code2,
  Compass,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Presentation,
  Search,
  Sparkles,
  Sun,
  User,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.js';
import { useTheme } from '../context/ThemeContext.js';
import { Avatar } from '../components/ui/Avatar.js';
import { DropdownMenu } from '../components/ui/DropdownMenu.js';
import { Tooltip } from '../components/ui/Tabs.js';
import { NotificationDropdown } from '../components/notifications/NotificationDropdown.js';
import { GlobalSearchModal } from '../components/search/GlobalSearchModal.js';
import { PageTransition } from '../components/ui/MotionPrimitives.js';

interface NavLinkItem {
  path: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  matchPrefixes?: string[];
}

interface NavGroup {
  label: string;
  items: NavLinkItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Learning',
    items: [
      { path: '/dashboard', label: 'Overview', icon: LayoutDashboard },
      { path: '/discover', label: 'Discover', icon: Compass },
      { path: '/connections', label: 'Connections', icon: Users },
      { path: '/chat', label: 'Messages', icon: MessageSquare },
      { path: '/sessions', label: 'Sessions', icon: Calendar, matchPrefixes: ['/sessions'] },
    ],
  },
  {
    label: 'Collaboration',
    items: [
      { path: '/workspace', label: 'Resources', icon: BookOpen },
      { path: '/code', label: 'Code Workspaces', icon: Code2, matchPrefixes: ['/code'] },
      { path: '/study-rooms', label: 'Study Rooms', icon: Presentation, matchPrefixes: ['/study-rooms'] },
    ],
  },
  {
    label: 'Account',
    items: [
      { path: '/profile', label: 'Profile', icon: User, matchPrefixes: ['/profile'] },
    ],
  },
];

function getRouteMeta(pathname: string): { section: string; title: string } {
  if (pathname === '/dashboard') return { section: 'Learning', title: 'Overview' };
  if (pathname.startsWith('/discover')) return { section: 'Learning', title: 'Discover Partners' };
  if (pathname.startsWith('/connections')) return { section: 'Learning', title: 'Connections' };
  if (pathname.startsWith('/chat')) return { section: 'Learning', title: 'Messages' };
  if (pathname.startsWith('/sessions/')) return { section: 'Learning', title: 'Session Details' };
  if (pathname.startsWith('/sessions')) return { section: 'Learning', title: 'Study Sessions' };
  if (pathname.startsWith('/workspace')) return { section: 'Collaboration', title: 'Learning Resources' };
  if (pathname.startsWith('/code/')) return { section: 'Collaboration', title: 'Code Workspace' };
  if (pathname.startsWith('/code')) return { section: 'Collaboration', title: 'Code Workspaces' };
  if (pathname.startsWith('/study-rooms/')) return { section: 'Collaboration', title: 'Study Room' };
  if (pathname.startsWith('/study-rooms')) return { section: 'Collaboration', title: 'Study Rooms' };
  if (pathname.startsWith('/profile/edit')) return { section: 'Account', title: 'Edit Profile' };
  if (pathname.startsWith('/profile')) return { section: 'Account', title: 'Profile' };
  return { section: 'SkillSwap', title: 'Workspace' };
}

function isRouteActive(pathname: string, item: NavLinkItem): boolean {
  if (pathname === item.path) return true;
  if (item.matchPrefixes) {
    return item.matchPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  }
  return false;
}

const SIDEBAR_STORAGE_KEY = 'peerlume_sidebar_collapsed';

export const AppShell: React.FC = () => {
  const { user, logout } = useAuth();
  const { effectiveTheme, toggleTheme, reducedMotion, setReducedMotion } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);

  const isFocusedWorkspace =
    location.pathname.startsWith('/chat') ||
    location.pathname.startsWith('/code/') ||
    location.pathname.startsWith('/study-rooms/');

  const routeMeta = getRouteMeta(location.pathname);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname, location.search]);

  // Global Cmd/Ctrl+K search shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Mobile drawer Escape & focus management
  useEffect(() => {
    if (!mobileNavOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const firstLink = mobileDrawerRef.current?.querySelector<HTMLElement>('a, button');
      firstLink?.focus();
    }, 10);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileNavOpen(false);
        mobileMenuTriggerRef.current?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileNavOpen]);

  const toggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setLogoutError(null);
    try {
      await logout();
      navigate('/', { replace: true });
    } catch {
      setLogoutError('Unable to sign out right now. Please try again.');
    } finally {
      setSigningOut(false);
    }
  };

  const renderNavLink = (item: NavLinkItem, collapsed: boolean, onSelect?: () => void) => {
    const active = isRouteActive(location.pathname, item);
    const Icon = item.icon;
    const linkEl = (
      <Link
        key={item.path}
        to={item.path}
        onClick={onSelect}
        aria-current={active ? 'page' : undefined}
        aria-label={collapsed ? item.label : undefined}
        className={`flex items-center gap-3 rounded-lg text-sm font-medium transition-colors min-h-[40px] ${
          collapsed ? 'justify-center px-2 py-2' : 'px-3 py-2'
        } ${
          active
            ? 'bg-accent-subtle text-accent-foreground border border-accent-border font-semibold'
            : 'text-foreground-secondary hover:text-foreground hover:bg-surface-hover border border-transparent'
        }`}
      >
        <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
    );

    if (collapsed) {
      return (
        <Tooltip key={item.path} content={item.label} position="right">
          {linkEl}
        </Tooltip>
      );
    }

    return linkEl;
  };

  const renderSidebarContent = (collapsed: boolean, onSelect?: () => void) => (
    <div className="flex flex-col h-full">
      {/* Brand header */}
      <div
        className={`h-14 border-b border-border flex items-center shrink-0 ${
          collapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <Link
          to="/dashboard"
          onClick={onSelect}
          className="flex items-center gap-2.5 min-w-0 rounded-lg p-1 -ml-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" aria-hidden="true" />
          </div>
          {!collapsed && (
            <span className="text-base font-bold tracking-tight text-foreground truncate">
              Skill<span className="text-primary font-semibold">Swap</span>
            </span>
          )}
        </Link>
      </div>

      {/* Scrollable Navigation Groups */}
      <nav aria-label="Primary application navigation" className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            {!collapsed ? (
              <div className="px-3 pb-1 text-xs font-semibold text-foreground-muted tracking-wide">
                {group.label}
              </div>
            ) : (
              <div className="mx-2 my-1 border-t border-border-subtle" aria-hidden="true" />
            )}
            <div className="space-y-1">
              {group.items.map((item) => renderNavLink(item, collapsed, onSelect))}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Collapse Toggle (Desktop lg+ only) */}
      <div className="hidden lg:flex border-t border-border p-3 justify-end">
        <button
          type="button"
          onClick={toggleSidebarCollapse}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand sidebar navigation' : 'Collapse sidebar navigation'}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-foreground-secondary hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
        >
          {collapsed ? (
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          ) : (
            <>
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Collapse sidebar</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Skip Navigation for keyboard & screen-reader users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-primary focus:text-primary-foreground focus:text-sm focus:font-semibold focus:shadow-md"
      >
        Skip to main content
      </a>

      {/* Persistent Tablet (compact rail) & Desktop (expanded or collapsed) Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 sticky top-0 h-screen border-r border-border bg-surface transition-[width] duration-150 z-30 ${
          sidebarCollapsed ? 'md:w-[68px]' : 'md:w-[68px] lg:w-60'
        }`}
      >
        {/* On md..lg render compact icons unless lg+ overrides */}
        <div className="flex flex-col h-full lg:hidden">
          {renderSidebarContent(true)}
        </div>
        <div className="hidden lg:flex flex-col h-full">
          {renderSidebarContent(sidebarCollapsed)}
        </div>
      </aside>

      {/* Mobile Navigation Drawer (< md) */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            aria-hidden="true"
            onClick={() => setMobileNavOpen(false)}
          />
          <div
            ref={mobileDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation menu"
            className="relative w-72 max-w-[85vw] bg-surface border-r border-border h-full flex flex-col shadow-xl z-10"
          >
            <div className="absolute top-2.5 right-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-foreground-secondary hover:text-foreground hover:bg-surface-hover cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarContent(false, () => setMobileNavOpen(false))}
          </div>
        </div>
      )}

      {/* Main Column: Compact Topbar + Active Workspace / Page Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 border-b border-border bg-surface/95 backdrop-blur-sm px-3 sm:px-6 flex items-center justify-between gap-3">
          {/* Left: Mobile Drawer Button & Page Title / Breadcrumb */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              ref={mobileMenuTriggerRef}
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileNavOpen}
              className="md:hidden min-h-[44px] min-w-[44px] -ml-1.5 inline-flex items-center justify-center rounded-lg text-foreground-secondary hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <span className="hidden sm:inline text-xs font-medium text-foreground-muted">
                {routeMeta.section}
              </span>
              <span className="hidden sm:inline text-foreground-muted text-xs" aria-hidden="true">
                /
              </span>
              <span className="text-sm sm:text-base font-semibold text-foreground truncate">
                {routeMeta.title}
              </span>
            </div>
          </div>

          {/* Right: Search, Notifications, Theme, User Account Menu */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchModalOpen(true)}
              className="inline-flex items-center gap-2 h-9 px-2.5 sm:px-3 text-xs font-medium text-foreground-secondary hover:text-foreground bg-surface-muted hover:bg-surface-hover border border-border rounded-lg transition-colors cursor-pointer"
              title="Search SkillSwap (Ctrl+K)"
              aria-label="Open global search"
            >
              <Search className="w-4 h-4 text-foreground-muted" aria-hidden="true" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[11px] font-mono bg-surface border border-border rounded text-foreground-muted">
                ⌘K
              </kbd>
            </button>

            {user && <NotificationDropdown />}

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-border bg-surface hover:bg-surface-hover text-foreground-secondary hover:text-foreground transition-colors cursor-pointer"
              title={`Switch to ${effectiveTheme === 'dark' ? 'light' : 'dark'} mode`}
              aria-label={`Switch to ${effectiveTheme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {effectiveTheme === 'dark' ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            {user && (
              <DropdownMenu
                align="right"
                label="Account menu"
                header={
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">{user.fullName}</p>
                    <p className="text-xs text-foreground-muted truncate">{user.email}</p>
                  </div>
                }
                trigger={
                  <span className="inline-flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg hover:bg-surface-hover border border-transparent hover:border-border transition-colors">
                    <Avatar src={user.avatarUrl} name={user.fullName} size="sm" />
                    <span className="hidden xl:inline text-xs font-medium text-foreground max-w-[120px] truncate">
                      {user.fullName}
                    </span>
                  </span>
                }
                items={[
                  {
                    id: 'view-profile',
                    label: 'View Profile',
                    icon: <User className="w-4 h-4" />,
                    onClick: () => navigate('/profile'),
                  },
                  {
                    id: 'edit-profile',
                    label: 'Edit Profile',
                    icon: <UserCog className="w-4 h-4" />,
                    onClick: () => navigate('/profile/edit'),
                  },
                  {
                    id: 'reduced-motion',
                    label: reducedMotion ? 'Reduced Motion: On' : 'Reduced Motion: Off',
                    icon: <Sparkles className="w-4 h-4" />,
                    onClick: () => setReducedMotion(!reducedMotion),
                  },
                  {
                    id: 'logout',
                    label: signingOut ? 'Signing Out...' : 'Sign Out',
                    icon: <LogOut className="w-4 h-4" />,
                    danger: true,
                    disabled: signingOut,
                    onClick: handleLogout,
                  },
                ]}
              />
            )}
          </div>
        </header>

        {logoutError && (
          <div role="alert" className="px-4 py-2 bg-danger-subtle border-b border-danger/25 text-xs text-danger-foreground flex items-center justify-between">
            <span>{logoutError}</span>
            <button type="button" onClick={() => setLogoutError(null)} className="underline cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        <main
          id="main-content"
          className={`flex-1 flex flex-col min-w-0 ${
            isFocusedWorkspace ? 'overflow-hidden' : ''
          }`}
        >
          <PageTransition
            routeKey={location.pathname}
            className={`flex-1 flex flex-col min-w-0 ${
              isFocusedWorkspace ? 'overflow-hidden' : ''
            }`}
          >
            <Outlet />
          </PageTransition>
        </main>
      </div>

      <GlobalSearchModal isOpen={searchModalOpen} onClose={() => setSearchModalOpen(false)} />
    </div>
  );
};
