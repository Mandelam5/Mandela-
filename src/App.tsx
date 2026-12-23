import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Home,
  KeyRound,
  Moon,
  ShieldCheck,
  Sun,
  UserCircle2,
  X,
} from 'lucide-react';
import { AccountSection, AccountView } from './components/AccountView';
import { ApisView } from './components/ApisView';
import { AuthView } from './components/AuthView';
import { DashboardView } from './components/DashboardView';
import { NotificationsView } from './components/NotificationsView';
import { SecurityView } from './components/SecurityView';
import {
  OfflineIndicator,
  PWAInstallButton,
  SplashScreen,
  VelvoraLogo,
} from './components/VelvoraBrand';
import { apiRequest, setAuthToken, setUnauthorizedHandler } from './lib/api';
import {
  NavTab,
  ProviderCapabilities,
  SecuritySection,
  ThemeMode,
  ToastNotice,
  UserProfile,
} from './types';

function resolveThemeMode(mode: ThemeMode): 'dark' | 'light' {
  if (mode === 'light' || mode === 'dark') return mode;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

function getInitialTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem('velvora-theme');
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
  } catch {
    // Ignore storage read errors
  }
  return 'dark';
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'security', label: 'Security', icon: ShieldCheck },
  { id: 'apis', label: 'APIs', icon: KeyRound },
  { id: 'alerts', label: 'Alerts', icon: Bell },
  { id: 'account', label: 'Account', icon: UserCircle2 },
];

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [splashFading, setSplashFading] = useState(false);

  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [resolvedTheme, setResolvedTheme] = useState<'dark' | 'light'>(() =>
    resolveThemeMode(getInitialTheme())
  );

  const [user, setUser] = useState<UserProfile | null>(null);
  const [providers, setProviders] = useState<ProviderCapabilities>({
    totpSupported: true,
    emailProviderConfigured: false,
    smsProviderConfigured: false,
    telegramProviderConfigured: false,
    persistentEncryptionKey: false,
  });

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [accountSection, setAccountSection] = useState<AccountSection>('profile');
  const [securitySection, setSecuritySection] = useState<SecuritySection>('incidents');
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const pushToast = useCallback((kind: ToastNotice['kind'], message: string) => {
    const id = Date.now();
    setToast({ id, kind, message });
    window.setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 4200);
  }, []);

  // Branded splash screen (~900ms, compositor fade)
  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setSplashFading(true), 680);
    const hideTimer = window.setTimeout(() => setShowSplash(false), 1020);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  // Sync theme class + theme-color meta tag
  useEffect(() => {
    const apply = () => {
      const next = resolveThemeMode(theme);
      setResolvedTheme(next);
      document.documentElement.classList.toggle('dark', next === 'dark');
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', next === 'dark' ? '#0B0E14' : '#F6F7F9');
      try {
        localStorage.setItem('velvora-theme', theme);
      } catch {
        // Ignore storage write errors
      }
    };
    apply();
    if (theme === 'system' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [theme]);

  // Global 401 session expiry reset
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthToken(null);
      setUser(null);
      pushToast('info', 'Session ended. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, [pushToast]);

  const handleAuthenticated = (
    token: string,
    profile: UserProfile,
    caps: ProviderCapabilities
  ) => {
    setAuthToken(token);
    setUser(profile);
    setProviders(caps);
    setActiveTab('home');
    if (profile.themePreference) {
      setTheme(profile.themePreference);
    }
  };

  const handleSignOut = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', skipAuthRedirect: true });
    } catch {
      // Ignore logout network failure; clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
    setUnreadCount(0);
    setActiveTab('home');
    pushToast('info', 'Signed out of VELVORA.');
  };

  const handleToggleTheme = () => {
    const next: ThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user) {
      void apiRequest<{ user: UserProfile }>('/api/me/settings', {
        method: 'PATCH',
        body: { themePreference: next },
      })
        .then((res) => setUser(res.user))
        .catch(() => {});
    }
  };

  const handleNavigate = (tab: NavTab, section?: string) => {
    setActiveTab(tab);
    if (tab === 'account' && section) setAccountSection(section as AccountSection);
    if (tab === 'security' && section) setSecuritySection(section as SecuritySection);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const initials = user
    ? user.displayName
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'V';

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#0F141E] transition-colors dark:bg-[#0B0E14] dark:text-[#F1F4F9]">
      {showSplash && (
        <SplashScreen
          fading={splashFading}
          onSkip={() => {
            setSplashFading(true);
            window.setTimeout(() => setShowSplash(false), 180);
          }}
        />
      )}

      {!user ? (
        <AuthView
          theme={theme}
          resolvedTheme={resolvedTheme}
          onToggleTheme={handleToggleTheme}
          onAuthenticated={handleAuthenticated}
          onToast={pushToast}
        />
      ) : (
        <div className="flex min-h-screen">
          {/* Desktop Left Sidebar */}
          <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-[#E3E6EC] bg-white dark:border-[#1E2534] dark:bg-[#0F141D] lg:flex">
            <div className="flex h-16 items-center gap-2.5 border-b border-[#ECEFF4] px-5 dark:border-[#1B2230]">
              <VelvoraLogo size={28} />
              <span className="font-display text-base font-semibold tracking-[0.16em] text-[#0F141E] dark:text-white">
                VELVORA
              </span>
            </div>

            <nav className="flex-1 space-y-1 p-3" aria-label="Primary navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3.5 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#2451F5]/10 text-[#2451F5] dark:bg-[#4C74FF]/15 dark:text-white'
                        : 'text-[#505A6B] hover:bg-[#F2F4F8] hover:text-[#0F141E] dark:text-[#8E98AA] dark:hover:bg-[#171E2B] dark:hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-[18px] w-[18px] shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'alerts' && unreadCount > 0 && (
                      <span className="text-xs font-semibold tabular-nums text-[#2451F5] dark:text-[#7899FF]">
                        {unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-[#ECEFF4] p-4 dark:border-[#1B2230]">
              <button
                type="button"
                onClick={() => handleNavigate('account', 'profile')}
                className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-[#F2F4F8] dark:hover:bg-[#171E2B]"
              >
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-display text-xs font-semibold text-white"
                  style={{ backgroundColor: user.avatarColor }}
                >
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[#0F141E] dark:text-white">
                    {user.displayName}
                  </div>
                  <div className="truncate text-xs text-[#5C6575] dark:text-[#8E98AA]">
                    {user.title || user.email}
                  </div>
                </div>
              </button>
            </div>
          </aside>

          {/* Main Workspace Area */}
          <div className="flex min-h-screen flex-1 flex-col lg:pl-60">
            {/* Compact Top App Bar (52px mobile, 64px desktop) */}
            <header className="sticky top-0 z-20 flex h-[52px] items-center justify-between gap-4 border-b border-[#E3E6EC] bg-white/90 px-4 backdrop-blur-md dark:border-[#1E2534] dark:bg-[#0B0E14]/90 lg:h-16 lg:px-8">
              <div className="flex items-center gap-2.5 lg:hidden">
                <VelvoraLogo size={26} />
                <span className="font-display text-sm font-semibold tracking-[0.14em] text-[#0F141E] dark:text-white whitespace-nowrap shrink-0">
                  VELVORA
                </span>
              </div>
              <div className="hidden text-sm font-medium text-[#5C6575] dark:text-[#8E98AA] lg:block">
                {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <PWAInstallButton variant="compact" />
                <button
                  type="button"
                  onClick={handleToggleTheme}
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#E3E6EC] bg-white text-[#394253] transition-colors hover:bg-[#EFF1F5] dark:border-[#222938] dark:bg-[#131822] dark:text-[#C5CCD9] dark:hover:bg-[#1C2333]"
                  aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
                >
                  {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
              </div>
            </header>

            <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-7">
              {activeTab === 'home' && (
                <DashboardView
                  user={user}
                  resolvedTheme={resolvedTheme}
                  onNavigate={handleNavigate}
                  onUnreadCount={setUnreadCount}
                />
              )}
              {activeTab === 'security' && (
                <SecurityView initialSection={securitySection} onToast={pushToast} />
              )}
              {activeTab === 'apis' && <ApisView onToast={pushToast} />}
              {activeTab === 'alerts' && (
                <NotificationsView onUnreadCount={setUnreadCount} onToast={pushToast} />
              )}
              {activeTab === 'account' && (
                <AccountView
                  user={user}
                  providers={providers}
                  initialSection={accountSection}
                  theme={theme}
                  onChangeTheme={setTheme}
                  onUserUpdated={setUser}
                  onSignOut={handleSignOut}
                  onToast={pushToast}
                />
              )}
            </main>
          </div>

          {/* Mobile Bottom Thumb Navigation (60px height) */}
          <nav
            aria-label="Mobile navigation"
            className="fixed bottom-0 left-0 right-0 z-30 grid h-[60px] grid-cols-5 items-center border-t border-[#E3E6EC] bg-white/95 backdrop-blur-md pb-safe dark:border-[#1E2534] dark:bg-[#0F141D]/95 lg:hidden"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                    active
                      ? 'text-[#2451F5] dark:text-[#6F90FF]'
                      : 'text-[#636D7E] dark:text-[#8E98AA]'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="leading-none">{item.label}</span>
                  {item.id === 'alerts' && unreadCount > 0 && (
                    <span className="absolute right-3 top-1.5 min-w-[16px] rounded-full bg-[#2451F5] px-1 text-[9px] font-semibold leading-4 text-white tabular-nums dark:bg-[#4C74FF]">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div
          role={toast.kind === 'error' ? 'alert' : 'status'}
          className={`fixed left-4 right-4 top-16 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium shadow-xl lg:bottom-6 lg:left-auto lg:right-6 lg:top-auto ${
            toast.kind === 'error'
              ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950 dark:text-red-200'
              : toast.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950 dark:text-emerald-200'
              : 'border-[#D8DCE5] bg-white text-[#0F141E] dark:border-[#2A3347] dark:bg-[#1A202E] dark:text-white'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg opacity-70 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
