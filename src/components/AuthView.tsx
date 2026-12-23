import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { ApiError, apiRequest } from '../lib/api';
import { ProviderCapabilities, ThemeMode, UserProfile } from '../types';
import {
  PWAInstallButton,
  VELVORA_BACKDROP_SRC,
  VELVORA_ICON_SRC,
  VelvoraLogo,
} from './VelvoraBrand';
import { OtpInput } from './OtpInput';

type AuthMode = 'login' | 'register' | 'recover';

interface AuthViewProps {
  theme: ThemeMode;
  resolvedTheme: 'dark' | 'light';
  onToggleTheme: () => void;
  onAuthenticated: (token: string, user: UserProfile, providers: ProviderCapabilities) => void;
  onToast: (kind: 'success' | 'error' | 'info', message: string) => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  resolvedTheme,
  onToggleTheme,
  onAuthenticated,
  onToast,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [requiresTotp, setRequiresTotp] = useState(false);
  const [recoverChannel, setRecoverChannel] = useState<'totp' | 'email' | 'telegram'>('totp');
  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [healthProviders, setHealthProviders] = useState<ProviderCapabilities>({
    totpSupported: true,
    emailProviderConfigured: false,
    smsProviderConfigured: false,
    telegramProviderConfigured: false,
    persistentEncryptionKey: false,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    void apiRequest<{ providers?: ProviderCapabilities }>('/api/health', { skipAuthRedirect: true })
      .then((res) => {
        if (res.providers) setHealthProviders(res.providers);
      })
      .catch(() => {});
  }, []);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setInfo(null);
    setRequiresTotp(false);
    setTotpCode('');
    setOtpSent(false);
  };

  const handleRequestOtp = async () => {
    if (recoverChannel === 'totp') return;
    if (!email.trim()) {
      setError('Enter your account email first.');
      return;
    }
    setError(null);
    setInfo(null);
    setSendingOtp(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>('/api/auth/otp/request', {
        method: 'POST',
        body: { email, channel: recoverChannel, purpose: 'recover' },
        skipAuthRedirect: true,
      });
      setOtpSent(true);
      setInfo(res.message);
      onToast('info', `Verification code requested via ${recoverChannel}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP code.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);

    try {
      if (mode === 'register') {
        const res = await apiRequest<{
          token: string;
          user: UserProfile;
          providers: ProviderCapabilities;
        }>('/api/auth/register', {
          method: 'POST',
          body: { displayName, email, password },
          skipAuthRedirect: true,
        });
        onToast('success', 'Welcome to VELVORA. Your account has been created.');
        onAuthenticated(res.token, res.user, res.providers);
      } else if (mode === 'login') {
        const res = await apiRequest<{
          token?: string;
          user?: UserProfile;
          providers?: ProviderCapabilities;
          requiresTotp?: boolean;
        }>('/api/auth/login', {
          method: 'POST',
          body: {
            email,
            password,
            totpCode: requiresTotp ? totpCode : undefined,
          },
          skipAuthRedirect: true,
        });

        if (res.requiresTotp) {
          setRequiresTotp(true);
          setInfo('Enter the 6-digit code from your authenticator app to finish signing in.');
          return;
        }

        if (res.token && res.user && res.providers) {
          onToast('success', 'Signed in to VELVORA.');
          onAuthenticated(res.token, res.user, res.providers);
        }
      } else if (mode === 'recover') {
        const res =
          recoverChannel === 'totp'
            ? await apiRequest<{ ok: boolean; message: string }>('/api/auth/recover', {
                method: 'POST',
                body: { email, totpCode, newPassword },
                skipAuthRedirect: true,
              })
            : await apiRequest<{ ok: boolean; message: string }>('/api/auth/otp/verify-recover', {
                method: 'POST',
                body: { email, channel: recoverChannel, code: totpCode, newPassword },
                skipAuthRedirect: true,
              });
        setMode('login');
        setPassword('');
        setNewPassword('');
        setTotpCode('');
        setOtpSent(false);
        setInfo(res.message);
        onToast('success', 'Password updated. You can sign in now.');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.data.requiresTotp) setRequiresTotp(true);
      } else {
        setError('Network error. Check your connection and try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const hasMinLen = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#0F141E] dark:bg-[#0B0E14] dark:text-[#F1F4F9] lg:grid lg:grid-cols-12">
      {/* Desktop Editorial Visual Column */}
      <aside className="relative hidden overflow-hidden bg-[#0B0E14] lg:col-span-5 lg:flex lg:flex-col lg:justify-between xl:col-span-6">
        <img
          src={VELVORA_BACKDROP_SRC}
          alt="VELVORA architectural steel and glass geometry"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-85"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E14]/95 via-[#0B0E14]/55 to-[#0B0E14]/40" />

        <div className="relative z-10 flex items-center gap-3 p-10">
          <div className="h-10 w-10 overflow-hidden rounded-xl border border-white/15 bg-[#0B0E14]">
            <img
              src={VELVORA_ICON_SRC}
              alt="VELVORA icon"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          </div>
          <span className="font-display text-xl font-semibold tracking-[0.18em] text-white">
            VELVORA
          </span>
        </div>

        <div className="relative z-10 max-w-lg p-10 pb-12">
          <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight text-white [text-wrap:balance]">
            Built for precision on every mobile screen.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#C5CCD9]">
            Manage authenticated sessions, TOTP verification, encrypted API endpoints, notifications, and audit history from one installable workspace—ready for Android packaging.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-6 border-t border-white/15 pt-6 text-xs text-[#C5CCD9]">
            <div>
              <div className="font-display text-sm font-semibold text-white">Scrypt + TOTP</div>
              <div className="mt-1 text-[#9BA5B7]">RFC 6238 verified</div>
            </div>
            <div>
              <div className="font-display text-sm font-semibold text-white">PWA + APK</div>
              <div className="mt-1 text-[#9BA5B7]">Capacitor ready</div>
            </div>
            <div>
              <div className="font-display text-sm font-semibold text-white">Dual Theme</div>
              <div className="mt-1 text-[#9BA5B7]">Light &amp; Dark UI</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Authentication Form Column */}
      <main className="flex min-h-screen flex-col justify-between px-5 py-6 sm:px-8 lg:col-span-7 lg:px-14 xl:col-span-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 lg:hidden">
            <VelvoraLogo size={32} />
            <span className="font-display text-lg font-semibold tracking-[0.14em] text-[#0F141E] dark:text-white">
              VELVORA
            </span>
          </div>
          <div className="hidden text-xs text-[#5C6575] dark:text-[#8E98AA] lg:block">
            Account access
          </div>
          <div className="flex items-center gap-2">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={onToggleTheme}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#E3E6EC] bg-white text-[#394253] transition-colors hover:bg-[#EFF1F5] dark:border-[#222938] dark:bg-[#131822] dark:text-[#C5CCD9] dark:hover:bg-[#1C2333]"
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="mx-auto my-8 w-full max-w-md animate-velvora-enter">
          <div className="mb-7">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#0F141E] dark:text-white sm:text-3xl">
              {mode === 'login' && (requiresTotp ? 'Two-factor verification' : 'Sign in to VELVORA')}
              {mode === 'register' && 'Create your account'}
              {mode === 'recover' && 'Recover your password'}
            </h2>
            <p className="mt-2 text-sm text-[#5C6575] dark:text-[#8E98AA]">
              {mode === 'login' &&
                (requiresTotp
                  ? 'Confirm your identity with your authenticator app.'
                  : 'Enter your credentials to access your workspace.')}
              {mode === 'register' &&
                'Set up a personal account secured with salted password hashing.'}
              {mode === 'recover' &&
                'Reset your password using your enrolled 6-digit authenticator code.'}
            </p>
          </div>

          {/* Segmented Mode Control */}
          <div className="mb-6 grid grid-cols-3 gap-1 rounded-xl bg-[#E8EBF1] p-1 dark:bg-[#131822]">
            {([
              { id: 'login', label: 'Sign in' },
              { id: 'register', label: 'Register' },
              { id: 'recover', label: 'Recover' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchMode(tab.id)}
                className={`min-h-[40px] whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-colors ${
                  mode === tab.id
                    ? 'bg-white text-[#0F141E] shadow-sm dark:bg-[#222938] dark:text-white'
                    : 'text-[#5C6575] hover:text-[#0F141E] dark:text-[#8E98AA] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs leading-relaxed text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {info && (
            <div
              role="status"
              className="mb-4 rounded-xl border border-[#2451F5]/25 bg-[#2451F5]/5 px-3.5 py-3 text-xs leading-relaxed text-[#1D42CC] dark:border-[#4C74FF]/30 dark:bg-[#4C74FF]/10 dark:text-[#A4BAFF]"
            >
              {info}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]"
                >
                  Full name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#808999]" />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Alex Mercer"
                    className="min-h-[46px] w-full rounded-xl border border-[#D8DCE5] bg-white pl-10 pr-4 text-sm text-[#0F141E] placeholder-[#8E98AA] transition-colors focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#131822] dark:text-white dark:placeholder-[#5E687B] dark:focus:border-[#4C74FF]"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]"
              >
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#808999]" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  disabled={mode === 'login' && requiresTotp}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="min-h-[46px] w-full rounded-xl border border-[#D8DCE5] bg-white pl-10 pr-4 text-sm text-[#0F141E] placeholder-[#8E98AA] transition-colors focus:border-[#2451F5] focus:outline-none disabled:opacity-60 dark:border-[#252D3F] dark:bg-[#131822] dark:text-white dark:placeholder-[#5E687B] dark:focus:border-[#4C74FF]"
                />
              </div>
            </div>

            {mode !== 'recover' && !(mode === 'login' && requiresTotp) && (
              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#808999]" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="min-h-[46px] w-full rounded-xl border border-[#D8DCE5] bg-white pl-10 pr-11 text-sm text-[#0F141E] placeholder-[#8E98AA] transition-colors focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#131822] dark:text-white dark:placeholder-[#5E687B] dark:focus:border-[#4C74FF]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-1 top-1/2 flex min-h-[40px] min-w-[40px] -translate-y-1/2 items-center justify-center rounded-lg text-[#6F7889] hover:text-[#0F141E] dark:text-[#8E98AA] dark:hover:text-white"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {mode === 'register' && (
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                    <span className={hasMinLen ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#6E7787] dark:text-[#788296]'}>
                      {hasMinLen ? '✓' : '·'} 8+ characters
                    </span>
                    <span className={hasLetter ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#6E7787] dark:text-[#788296]'}>
                      {hasLetter ? '✓' : '·'} Letter
                    </span>
                    <span className={hasNumber ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#6E7787] dark:text-[#788296]'}>
                      {hasNumber ? '✓' : '·'} Number
                    </span>
                  </div>
                )}
              </div>
            )}

            {mode === 'recover' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#E8EBF1] p-1 dark:bg-[#131822]">
                  {([
                    { id: 'totp', label: 'TOTP App' },
                    { id: 'email', label: 'Email OTP' },
                    { id: 'telegram', label: 'Telegram' },
                  ] as const).map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setRecoverChannel(ch.id);
                        setOtpSent(false);
                        setTotpCode('');
                        setError(null);
                      }}
                      className={`min-h-[36px] rounded-lg px-2 text-xs font-semibold transition-colors ${
                        recoverChannel === ch.id
                          ? 'bg-white text-[#0F141E] shadow-sm dark:bg-[#222938] dark:text-white'
                          : 'text-[#5C6575] dark:text-[#8E98AA]'
                      }`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>

                {recoverChannel !== 'totp' && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E3E6EC] bg-white px-3 py-2.5 text-xs dark:border-[#252D3F] dark:bg-[#131822]">
                    <span className="text-[#5C6575] dark:text-[#8E98AA]">
                      {recoverChannel === 'email'
                        ? healthProviders.emailProviderConfigured
                          ? 'Email delivery ready'
                          : 'Requires RESEND_API_KEY on server'
                        : healthProviders.telegramProviderConfigured
                        ? 'Telegram bot ready'
                        : 'Requires TELEGRAM_BOT_TOKEN on server'}
                    </span>
                    <button
                      type="button"
                      disabled={sendingOtp}
                      onClick={handleRequestOtp}
                      className="min-h-[34px] shrink-0 rounded-lg bg-[#2451F5]/10 px-3 text-xs font-semibold text-[#2451F5] hover:bg-[#2451F5]/20 disabled:opacity-50 dark:bg-[#4C74FF]/15 dark:text-[#8FA8FF]"
                    >
                      {sendingOtp ? 'Sending...' : otpSent ? 'Resend code' : 'Send code'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {(mode === 'recover' || (mode === 'login' && requiresTotp)) && (
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-totp-0"
                    className="flex items-center gap-1.5 text-xs font-medium text-[#394253] dark:text-[#C5CCD9]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#2451F5] dark:text-[#6F90FF]" />
                    {mode === 'recover' && recoverChannel === 'email'
                      ? 'Email OTP code'
                      : mode === 'recover' && recoverChannel === 'telegram'
                      ? 'Telegram OTP code'
                      : 'Authenticator OTP code'}
                  </label>
                  <span className="text-[11px] tabular-nums text-[#6E7787] dark:text-[#788296]">
                    6 digits · paste supported
                  </span>
                </div>
                <OtpInput
                  idPrefix="auth-totp"
                  value={totpCode}
                  onChange={setTotpCode}
                  disabled={busy}
                  error={Boolean(error && /code|otp|2fa/i.test(error))}
                  autoFocus
                />
              </div>
            )}

            {mode === 'recover' && (
              <div>
                <label
                  htmlFor="auth-new-password"
                  className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]"
                >
                  New password
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#808999]" />
                  <input
                    id="auth-new-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 chars with letter & number"
                    className="min-h-[46px] w-full rounded-xl border border-[#D8DCE5] bg-white pl-10 pr-11 text-sm text-[#0F141E] placeholder-[#8E98AA] transition-colors focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#131822] dark:text-white dark:placeholder-[#5E687B] dark:focus:border-[#4C74FF]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2451F5] px-4 py-3 text-sm font-semibold text-white transition-all hover:bg-[#1D42CC] active:scale-[0.99] disabled:opacity-60 dark:bg-[#4C74FF] dark:hover:bg-[#3A63F5]"
            >
              <span>
                {busy
                  ? 'Please wait...'
                  : mode === 'register'
                  ? 'Create VELVORA account'
                  : mode === 'recover'
                  ? 'Verify code & reset password'
                  : requiresTotp
                  ? 'Verify & sign in'
                  : 'Sign in'}
              </span>
              {!busy && <ArrowRight className="h-4 w-4" />}
            </button>

            {mode === 'login' && requiresTotp && (
              <button
                type="button"
                onClick={() => {
                  setRequiresTotp(false);
                  setTotpCode('');
                  setInfo(null);
                }}
                className="min-h-[40px] w-full text-xs font-medium text-[#5C6575] hover:text-[#0F141E] dark:text-[#8E98AA] dark:hover:text-white"
              >
                Use a different account
              </button>
            )}
          </form>

          {mode === 'recover' && (
            <p className="mt-5 text-xs leading-relaxed text-[#5C6575] dark:text-[#8E98AA]">
              OTP verification uses your enrolled authenticator app (Google Authenticator, Authy, or 1Password). For email/SMS recovery delivery, configure an authorized provider in server environment variables.
            </p>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E7787] dark:text-[#687387]">
          <span>VELVORA</span>
          <span>Encrypted session tokens · Stored in memory</span>
        </footer>
      </main>
    </div>
  );
};
