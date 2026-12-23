import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  LogOut,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
} from 'lucide-react';
import QRCode from 'qrcode';
import { apiRequest, formatRelativeTime } from '../lib/api';
import { ProviderCapabilities, SessionItem, ThemeMode, UserProfile } from '../types';
import { VELVORA_ICON_SRC } from './VelvoraBrand';
import { OtpInput } from './OtpInput';

export type AccountSection = 'profile' | 'security' | 'preferences' | 'android';

interface AccountViewProps {
  user: UserProfile;
  providers: ProviderCapabilities;
  initialSection: AccountSection;
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  onUserUpdated: (user: UserProfile) => void;
  onSignOut: () => void;
  onToast: (kind: 'success' | 'error' | 'info', message: string) => void;
}

const AVATAR_SWATCHES = [
  '#2451F5',
  '#0F766E',
  '#1E293B',
  '#4338CA',
  '#0369A1',
  '#334155',
] as const;

export const AccountView: React.FC<AccountViewProps> = ({
  user,
  providers,
  initialSection,
  theme,
  onChangeTheme,
  onUserUpdated,
  onSignOut,
  onToast,
}) => {
  const [section, setSection] = useState<AccountSection>(initialSection);

  // Profile state
  const [displayName, setDisplayName] = useState(user.displayName);
  const [title, setTitle] = useState(user.title);
  const [phone, setPhone] = useState(user.phone);
  const [bio, setBio] = useState(user.bio);
  const [timezone, setTimezone] = useState(user.timezone);
  const [avatarColor, setAvatarColor] = useState(user.avatarColor);
  const [savingProfile, setSavingProfile] = useState(false);

  // Security state
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [revokeOthersOnChange, setRevokeOthersOnChange] = useState(true);
  const [changingPassword, setChangingPassword] = useState(false);

  // TOTP enrollment state
  const [totpManualKey, setTotpManualKey] = useState<string | null>(null);
  const [totpQrDataUrl, setTotpQrDataUrl] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpDisablePassword, setTotpDisablePassword] = useState('');
  const [totpDisableCode, setTotpDisableCode] = useState('');
  const [totpBusy, setTotpBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  // Notification prefs state
  const [emailAlerts, setEmailAlerts] = useState(user.emailAlerts);
  const [securityAlerts, setSecurityAlerts] = useState(user.securityAlerts);
  const [apiAlerts, setApiAlerts] = useState(user.apiAlerts);
  const [pushDigest, setPushDigest] = useState(user.pushDigest);

  // Telegram OTP link state
  const [telegramChatId, setTelegramChatId] = useState(user.telegramChatId || '');
  const [savingTelegram, setSavingTelegram] = useState(false);
  const [testingChannel, setTestingChannel] = useState<'email' | 'telegram' | null>(null);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    setDisplayName(user.displayName);
    setTitle(user.title);
    setPhone(user.phone);
    setBio(user.bio);
    setTimezone(user.timezone);
    setAvatarColor(user.avatarColor);
    setEmailAlerts(user.emailAlerts);
    setSecurityAlerts(user.securityAlerts);
    setApiAlerts(user.apiAlerts);
    setPushDigest(user.pushDigest);
    setTelegramChatId(user.telegramChatId || '');
  }, [user]);

  const loadSessions = async () => {
    try {
      const res = await apiRequest<{ sessions: SessionItem[] }>('/api/sessions');
      setSessions(res.sessions);
    } catch {
      // Ignore silent session refresh errors
    }
  };

  useEffect(() => {
    if (section === 'security') {
      void loadSessions();
    }
  }, [section]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/me/profile', {
        method: 'PATCH',
        body: { displayName, title, phone, bio, timezone, avatarColor },
      });
      onUserUpdated(res.user);
      onToast('success', 'Profile saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPassword(true);
    try {
      const res = await apiRequest<{ ok: boolean; revokedCount: number }>('/api/me/password', {
        method: 'POST',
        body: {
          currentPassword,
          newPassword,
          revokeOtherSessions: revokeOthersOnChange,
        },
      });
      setCurrentPassword('');
      setNewPassword('');
      await loadSessions();
      onToast(
        'success',
        res.revokedCount > 0
          ? `Password updated and ${res.revokedCount} other session(s) signed out.`
          : 'Password updated.'
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to change password.');
    } finally {
      setChangingPassword(false);
    }
  };

  const startTotpSetup = async () => {
    setTotpBusy(true);
    try {
      const res = await apiRequest<{ manualKey: string; otpauthUri: string }>(
        '/api/me/totp/setup',
        { method: 'POST' }
      );
      setTotpManualKey(res.manualKey);
      const qr = await QRCode.toDataURL(res.otpauthUri, {
        width: 220,
        margin: 2,
        color: { dark: '#0B0E14', light: '#FFFFFF' },
      });
      setTotpQrDataUrl(qr);
      setTotpCode('');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not start 2FA setup.');
    } finally {
      setTotpBusy(false);
    }
  };

  const verifyTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setTotpBusy(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/me/totp/verify', {
        method: 'POST',
        body: { code: totpCode },
      });
      onUserUpdated(res.user);
      setTotpManualKey(null);
      setTotpQrDataUrl(null);
      setTotpCode('');
      onToast('success', 'Two-factor authentication is now enabled.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setTotpBusy(false);
    }
  };

  const disableTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setTotpBusy(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/me/totp/disable', {
        method: 'POST',
        body: { password: totpDisablePassword, code: totpDisableCode },
      });
      onUserUpdated(res.user);
      setTotpDisablePassword('');
      setTotpDisableCode('');
      onToast('info', 'Two-factor authentication disabled.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not disable 2FA.');
    } finally {
      setTotpBusy(false);
    }
  };

  const revokeSession = async (id: string) => {
    try {
      const res = await apiRequest<{ ok: boolean; revokedCurrent: boolean }>(
        `/api/sessions/${id}`,
        { method: 'DELETE' }
      );
      if (res.revokedCurrent) {
        onSignOut();
      } else {
        setSessions((prev) => prev.filter((s) => s.id !== id));
        onToast('info', 'Session revoked.');
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to revoke session.');
    }
  };

  const revokeOtherSessions = async () => {
    try {
      const res = await apiRequest<{ revoked: number }>('/api/sessions/revoke-others', {
        method: 'POST',
      });
      await loadSessions();
      onToast(
        'success',
        res.revoked > 0 ? `Signed out ${res.revoked} other device(s).` : 'No other active sessions.'
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to revoke sessions.');
    }
  };

  const savePreference = async (
    patch: Partial<Pick<UserProfile, 'themePreference' | 'emailAlerts' | 'securityAlerts' | 'apiAlerts' | 'pushDigest'>>
  ) => {
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/me/settings', {
        method: 'PATCH',
        body: patch,
      });
      onUserUpdated(res.user);
      if (patch.themePreference) {
        onChangeTheme(patch.themePreference);
      }
      onToast('success', 'Preference saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update setting.');
    }
  };

  const handleSaveTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTelegram(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/me/security-channels', {
        method: 'PATCH',
        body: { telegramChatId },
      });
      onUserUpdated(res.user);
      onToast(
        'success',
        res.user.telegramChatId ? 'Telegram Chat ID saved.' : 'Telegram Chat ID removed.'
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not save Telegram Chat ID.');
    } finally {
      setSavingTelegram(false);
    }
  };

  const handleTestOtpChannel = async (channel: 'email' | 'telegram') => {
    setTestingChannel(channel);
    try {
      const res = await apiRequest<{ message: string }>('/api/me/otp/test', {
        method: 'POST',
        body: { channel },
      });
      onToast('success', res.message);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'OTP test delivery failed.');
    } finally {
      setTestingChannel(null);
    }
  };

  const exportAccountJson = async () => {
    try {
      const payload = await apiRequest<Record<string, unknown>>('/api/export');
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'velvora-account-export.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast('success', 'Account data exported.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(true);
      onToast('info', 'Copied to clipboard.');
      setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      onToast('error', 'Clipboard copy unavailable on this browser.');
    }
  };

  const initials = user.displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-6 animate-velvora-enter">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F141E] dark:text-white">
            Account &amp; Settings
          </h1>
          <p className="mt-1 text-sm text-[#5C6575] dark:text-[#8E98AA]">
            Profile details, 2FA verification, active sessions, and Android APK packaging.
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#E3E6EC] bg-white px-4 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-[#222938] dark:bg-[#131822] dark:text-red-400 dark:hover:bg-red-950/30"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </section>

      {/* Sub-navigation Tabs */}
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-[#E8EBF1] p-1 dark:bg-[#131822]">
        {([
          { id: 'profile', label: 'Profile' },
          { id: 'security', label: 'Security & OTP' },
          { id: 'preferences', label: 'Preferences' },
          { id: 'android', label: 'Android Build' },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`min-h-[40px] flex-1 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors ${
              section === tab.id
                ? 'bg-white text-[#0F141E] shadow-sm dark:bg-[#222938] dark:text-white'
                : 'text-[#5C6575] hover:text-[#0F141E] dark:text-[#8E98AA] dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* PROFILE */}
      {section === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822] sm:p-6"
        >
          <div className="flex flex-col gap-4 border-b border-[#ECEFF4] pb-6 dark:border-[#1F2636] sm:flex-row sm:items-center">
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl font-display text-xl font-semibold text-white"
              style={{ backgroundColor: avatarColor }}
            >
              {initials || 'V'}
            </div>
            <div>
              <div className="font-display text-base font-semibold text-[#0F141E] dark:text-white">
                {user.displayName}
              </div>
              <div className="text-xs text-[#5C6575] dark:text-[#8E98AA]">{user.email}</div>
              <div className="mt-2.5 flex items-center gap-2">
                {AVATAR_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setAvatarColor(swatch)}
                    className={`h-7 w-7 rounded-full transition-transform ${
                      avatarColor === swatch ? 'scale-110 ring-2 ring-[#2451F5] ring-offset-2 dark:ring-offset-[#131822]' : ''
                    }`}
                    style={{ backgroundColor: swatch }}
                    aria-label={`Select avatar color ${swatch}`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                Display name
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                Role or title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Product Owner"
                className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                Phone number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 555 0100"
                className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                Timezone
              </label>
              <input
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                placeholder="UTC"
                className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                Bio
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Short note about your workspace role"
                className="w-full rounded-xl border border-[#D8DCE5] bg-white p-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
              />
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="min-h-[44px] rounded-xl bg-[#2451F5] px-5 text-xs font-semibold text-white hover:bg-[#1D42CC] disabled:opacity-60 dark:bg-[#4C74FF]"
            >
              {savingProfile ? 'Saving...' : 'Save profile'}
            </button>
          </div>
        </form>
      )}

      {/* SECURITY & OTP */}
      {section === 'security' && (
        <div className="space-y-5">
          {/* TOTP 2FA Card */}
          <section className="rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822] sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck
                    className={`h-5 w-5 ${
                      user.totpEnabled
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[#808999]'
                    }`}
                  />
                  <h2 className="font-display text-base font-semibold text-[#0F141E] dark:text-white">
                    Authenticator App OTP (RFC 6238)
                  </h2>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#5C6575] dark:text-[#8E98AA]">
                  {user.totpEnabled
                    ? 'Active. Sign-ins and password recovery require a 6-digit code from your authorized authenticator app.'
                    : 'Pair Google Authenticator, Authy, or 1Password to protect sign-ins and enable self-service password recovery.'}
                </p>
              </div>
              {!user.totpEnabled && !totpManualKey && (
                <button
                  type="button"
                  disabled={totpBusy}
                  onClick={startTotpSetup}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-[#2451F5] px-4 text-xs font-semibold text-white hover:bg-[#1D42CC] disabled:opacity-60 dark:bg-[#4C74FF]"
                >
                  {totpBusy ? 'Preparing...' : 'Enable 2FA'}
                </button>
              )}
            </div>

            {totpManualKey && (
              <form
                onSubmit={verifyTotp}
                className="mt-5 grid grid-cols-1 gap-5 border-t border-[#ECEFF4] pt-5 dark:border-[#1F2636] md:grid-cols-12"
              >
                <div className="flex flex-col items-center md:col-span-4">
                  {totpQrDataUrl && (
                    <img
                      src={totpQrDataUrl}
                      alt="VELVORA TOTP QR code"
                      className="h-44 w-44 rounded-xl border border-[#E3E6EC] bg-white p-2"
                    />
                  )}
                  <span className="mt-2 text-[11px] text-[#5C6575] dark:text-[#8E98AA]">
                    Scan with your authenticator app
                  </span>
                </div>
                <div className="space-y-4 md:col-span-8">
                  <div>
                    <div className="mb-1 text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                      Or enter setup key manually
                    </div>
                    <div className="flex items-center gap-2 rounded-xl border border-[#E3E6EC] bg-[#F8F9FB] px-3 py-2.5 dark:border-[#252D3F] dark:bg-[#0E131D]">
                      <code className="min-w-0 flex-1 break-all font-mono text-xs text-[#0F141E] dark:text-white">
                        {totpManualKey}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyText(totpManualKey)}
                        className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#5C6575] hover:bg-[#E8EBF1] dark:text-[#8E98AA] dark:hover:bg-[#1C2333]"
                        aria-label="Copy setup key"
                      >
                        {copiedKey ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="totp-verify-0"
                      className="mb-2 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]"
                    >
                      Verify 6-digit code
                    </label>
                    <div className="max-w-sm">
                      <OtpInput
                        idPrefix="totp-verify"
                        value={totpCode}
                        onChange={setTotpCode}
                        disabled={totpBusy}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={totpBusy || totpCode.length !== 6}
                      className="min-h-[44px] rounded-xl bg-[#2451F5] px-5 text-xs font-semibold text-white hover:bg-[#1D42CC] disabled:opacity-60 dark:bg-[#4C74FF]"
                    >
                      Confirm &amp; activate
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTotpManualKey(null);
                        setTotpQrDataUrl(null);
                      }}
                      className="min-h-[44px] rounded-xl border border-[#D8DCE5] px-4 text-xs font-semibold text-[#394253] dark:border-[#283145] dark:text-[#C5CCD9]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </form>
            )}

            {user.totpEnabled && (
              <form
                onSubmit={disableTotp}
                className="mt-5 space-y-3 border-t border-[#ECEFF4] pt-5 dark:border-[#1F2636]"
              >
                <p className="text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                  Disable authenticator verification
                </p>
                <div className="space-y-3">
                  <input
                    type="password"
                    required
                    placeholder="Current password"
                    value={totpDisablePassword}
                    onChange={(e) => setTotpDisablePassword(e.target.value)}
                    className="min-h-[44px] w-full max-w-sm rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                  />
                  <div className="max-w-sm">
                    <OtpInput
                      idPrefix="totp-disable"
                      value={totpDisableCode}
                      onChange={setTotpDisableCode}
                      disabled={totpBusy}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={totpBusy || totpDisableCode.length !== 6}
                    className="min-h-[44px] rounded-xl border border-red-200 px-5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30"
                  >
                    Disable 2FA
                  </button>
                </div>
              </form>
            )}

            <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[#ECEFF4] pt-4 text-xs text-[#5C6575] dark:border-[#1F2636] dark:text-[#8E98AA] sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <span className="font-medium text-[#0F141E] dark:text-white">TOTP App</span>
                <div>Ready (RFC 6238)</div>
              </div>
              <div>
                <span className="font-medium text-[#0F141E] dark:text-white">Email OTP (Resend)</span>
                <div>{providers.emailProviderConfigured ? 'Configured on server' : 'Add RESEND_API_KEY env'}</div>
                {providers.emailProviderConfigured && (
                  <button
                    type="button"
                    disabled={testingChannel === 'email'}
                    onClick={() => handleTestOtpChannel('email')}
                    className="mt-1.5 text-[11px] font-semibold text-[#2451F5] hover:underline disabled:opacity-50 dark:text-[#7899FF]"
                  >
                    {testingChannel === 'email' ? 'Sending...' : 'Send test code'}
                  </button>
                )}
              </div>
              <div>
                <span className="font-medium text-[#0F141E] dark:text-white">Telegram OTP (Bot API)</span>
                <div>{providers.telegramProviderConfigured ? 'Configured on server' : 'Add TELEGRAM_BOT_TOKEN'}</div>
                {providers.telegramProviderConfigured && user.telegramChatId && (
                  <button
                    type="button"
                    disabled={testingChannel === 'telegram'}
                    onClick={() => handleTestOtpChannel('telegram')}
                    className="mt-1.5 text-[11px] font-semibold text-[#2451F5] hover:underline disabled:opacity-50 dark:text-[#7899FF]"
                  >
                    {testingChannel === 'telegram' ? 'Sending...' : 'Send test code'}
                  </button>
                )}
              </div>
              <div>
                <span className="font-medium text-[#0F141E] dark:text-white">SMS OTP (Twilio)</span>
                <div>{providers.smsProviderConfigured ? 'Configured on server' : 'Add TWILIO_* env vars'}</div>
              </div>
            </div>

            <form
              onSubmit={handleSaveTelegram}
              className="mt-5 flex flex-col gap-3 border-t border-[#ECEFF4] pt-4 dark:border-[#1F2636] sm:flex-row sm:items-end"
            >
              <div className="flex-1">
                <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                  Authorized Telegram Chat ID (for Telegram OTP delivery)
                </label>
                <input
                  type="text"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  placeholder="e.g. 123456789"
                  className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 font-mono text-xs text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={savingTelegram}
                className="min-h-[44px] shrink-0 rounded-xl border border-[#D8DCE5] bg-white px-4 text-xs font-semibold text-[#0F141E] hover:bg-[#EFF1F5] disabled:opacity-60 dark:border-[#283145] dark:bg-[#19202F] dark:text-white dark:hover:bg-[#222B3F]"
              >
                {savingTelegram ? 'Saving...' : 'Save Chat ID'}
              </button>
            </form>
          </section>

          {/* Change Password */}
          <form
            onSubmit={handlePasswordChange}
            className="rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822] sm:p-6"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#808999]" />
              <h2 className="font-display text-base font-semibold text-[#0F141E] dark:text-white">
                Change password
              </h2>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <input
                type="password"
                required
                autoComplete="current-password"
                placeholder="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
              />
              <input
                type="password"
                required
                autoComplete="new-password"
                placeholder="New password (8+ chars, letter & number)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
              />
            </div>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex items-center gap-2 text-xs text-[#394253] dark:text-[#C5CCD9]">
                <input
                  type="checkbox"
                  checked={revokeOthersOnChange}
                  onChange={(e) => setRevokeOthersOnChange(e.target.checked)}
                  className="h-4 w-4 rounded border-[#D8DCE5] text-[#2451F5]"
                />
                Sign out all other devices
              </label>
              <button
                type="submit"
                disabled={changingPassword}
                className="min-h-[44px] rounded-xl bg-[#2451F5] px-5 text-xs font-semibold text-white hover:bg-[#1D42CC] disabled:opacity-60 dark:bg-[#4C74FF]"
              >
                {changingPassword ? 'Updating...' : 'Update password'}
              </button>
            </div>
          </form>

          {/* Active Sessions */}
          <section className="rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822] sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0F141E] dark:text-white">
                  Active sessions
                </h2>
                <p className="mt-0.5 text-xs text-[#5C6575] dark:text-[#8E98AA]">
                  Devices signed in with your account.
                </p>
              </div>
              {sessions.length > 1 && (
                <button
                  type="button"
                  onClick={revokeOtherSessions}
                  className="min-h-[40px] whitespace-nowrap rounded-xl border border-[#E3E6EC] px-3.5 text-xs font-semibold text-[#394253] hover:bg-[#EFF1F5] dark:border-[#283145] dark:text-[#C5CCD9] dark:hover:bg-[#1C2333]"
                >
                  Revoke other devices
                </button>
              )}
            </div>

            <ul className="mt-4 divide-y divide-[#ECEFF4] dark:divide-[#1F2636]">
              {sessions.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#0F141E] dark:text-white">
                      {s.deviceLabel}
                      {s.isCurrent && (
                        <span className="ml-2 text-xs font-medium text-[#2451F5] dark:text-[#6F90FF]">
                          · Current
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs tabular-nums text-[#6E7787] dark:text-[#788296]">
                      Last active {formatRelativeTime(s.lastActiveAt)} · Started{' '}
                      {formatRelativeTime(s.createdAt)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => revokeSession(s.id)}
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                    aria-label={`Revoke session ${s.deviceLabel}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* PREFERENCES */}
      {section === 'preferences' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822] sm:p-6">
            <h2 className="font-display text-base font-semibold text-[#0F141E] dark:text-white">
              Appearance
            </h2>
            <p className="mt-0.5 text-xs text-[#5C6575] dark:text-[#8E98AA]">
              Choose how VELVORA renders on your device.
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {([
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'system', label: 'System', icon: Smartphone },
              ] as const).map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => savePreference({ themePreference: opt.id })}
                    className={`flex min-h-[52px] items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#2451F5] bg-[#2451F5]/10 text-[#2451F5] dark:border-[#4C74FF] dark:bg-[#4C74FF]/15 dark:text-white'
                        : 'border-[#E3E6EC] bg-white text-[#394253] hover:bg-[#EFF1F5] dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-[#C5CCD9] dark:hover:bg-[#1A2232]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822] sm:p-6">
            <h2 className="font-display text-base font-semibold text-[#0F141E] dark:text-white">
              Notification preferences
            </h2>
            <div className="mt-4 divide-y divide-[#ECEFF4] dark:divide-[#1F2636]">
              {([
                {
                  key: 'securityAlerts' as const,
                  label: 'Security alerts',
                  desc: 'Sign-in warnings, 2FA changes, and password updates.',
                  value: securityAlerts,
                },
                {
                  key: 'apiAlerts' as const,
                  label: 'API configuration events',
                  desc: 'Notify when endpoints are added or checks fail.',
                  value: apiAlerts,
                },
                {
                  key: 'emailAlerts' as const,
                  label: 'Email alerts',
                  desc: 'Send important account notices when an email provider is configured.',
                  value: emailAlerts,
                },
                {
                  key: 'pushDigest' as const,
                  label: 'Daily summary digest',
                  desc: 'Collect non-urgent workspace reminders into a daily overview.',
                  value: pushDigest,
                },
              ]).map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-0">
                  <div>
                    <div className="text-sm font-medium text-[#0F141E] dark:text-white">
                      {row.label}
                    </div>
                    <div className="mt-0.5 text-xs text-[#5C6575] dark:text-[#8E98AA]">
                      {row.desc}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={row.value}
                    onClick={() => savePreference({ [row.key]: !row.value })}
                    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                      row.value ? 'bg-[#2451F5] dark:bg-[#4C74FF]' : 'bg-[#CBD2DF] dark:bg-[#2A3346]'
                    }`}
                  >
                    <span
                      className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        row.value ? 'left-6' : 'left-1'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822] sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F141E] dark:text-white">
                Export your data
              </h2>
              <p className="mt-0.5 text-xs text-[#5C6575] dark:text-[#8E98AA]">
                Download your profile, masked API metadata, notifications, and activity log as JSON.
              </p>
            </div>
            <button
              type="button"
              onClick={exportAccountJson}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#E3E6EC] px-4 text-xs font-semibold text-[#0F141E] hover:bg-[#EFF1F5] dark:border-[#283145] dark:text-white dark:hover:bg-[#1C2333]"
            >
              <Download className="h-4 w-4" />
              Download JSON
            </button>
          </section>
        </div>
      )}

      {/* ANDROID BUILD */}
      {section === 'android' && (
        <div className="space-y-5">
          <section className="flex flex-col gap-4 rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822] sm:flex-row sm:items-center sm:p-6">
            <img
              src={VELVORA_ICON_SRC}
              alt="VELVORA Android launcher icon"
              referrerPolicy="no-referrer"
              className="h-20 w-20 shrink-0 rounded-2xl border border-[#E3E6EC] object-cover dark:border-[#252D3F]"
            />
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F141E] dark:text-white">
                VELVORA Android Package
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#5C6575] dark:text-[#8E98AA]">
                Package ID <code className="font-mono text-[#0F141E] dark:text-white">com.velvora.app</code> · Version 2.0.0 · Min SDK 24 · Target SDK 35 · Adaptive launcher icons &amp; native offline retry screen included.
              </p>
            </div>
          </section>

          <section className="rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822] sm:p-6">
            <h3 className="font-display text-base font-semibold text-[#0F141E] dark:text-white">
              Phone-friendly cloud APK build (GitHub Actions)
            </h3>
            <ol className="mt-3 space-y-2.5 text-sm text-[#394253] dark:text-[#C5CCD9]">
              <li>1. Push or sync this project to a GitHub repository from your browser.</li>
              <li>2. Open the repository’s <strong>Actions</strong> tab on your Android phone.</li>
              <li>3. Select <strong>Build VELVORA Android APK</strong> and run the workflow.</li>
              <li>4. Download the compiled <code className="font-mono text-xs">velvora-apk</code> artifact straight to your phone and install.</li>
            </ol>
            <div className="mt-5 rounded-xl border border-[#E3E6EC] bg-[#F8F9FB] p-4 dark:border-[#252D3F] dark:bg-[#0E131D]">
              <div className="mb-2 flex items-center justify-between text-xs font-medium text-[#5C6575] dark:text-[#8E98AA]">
                <span>Local Gradle build command (optional)</span>
                <button
                  type="button"
                  onClick={() => copyText('cd android && gradle assembleRelease')}
                  className="inline-flex items-center gap-1 text-[#2451F5] hover:underline dark:text-[#6F90FF]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </button>
              </div>
              <code className="block break-all font-mono text-xs text-[#0F141E] dark:text-white">
                cd android &amp;&amp; gradle assembleRelease
              </code>
            </div>
          </section>

          <section className="rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822] sm:p-6">
            <h3 className="font-display text-base font-semibold text-[#0F141E] dark:text-white">
              Included Android source files
            </h3>
            <ul className="mt-3 grid grid-cols-1 gap-2 font-mono text-xs text-[#4C5566] dark:text-[#A4ADBE] sm:grid-cols-2">
              <li>capacitor.config.json</li>
              <li>.github/workflows/build-android-apk.yml</li>
              <li>android/settings.gradle</li>
              <li>android/build.gradle</li>
              <li>android/app/build.gradle</li>
              <li>android/app/proguard-rules.pro</li>
              <li>android/app/src/main/AndroidManifest.xml</li>
              <li>android/app/src/main/java/com/velvora/app/MainActivity.java</li>
              <li>android/app/src/main/res/mipmap-anydpi-v26/ic_launcher*.xml</li>
              <li>android/app/src/main/res/mipmap-*/ic_launcher*.png</li>
              <li>android/app/src/main/res/drawable/ic_launcher_foreground.png</li>
              <li>android/app/src/main/res/drawable/splash_logo.png</li>
              <li>ANDROID_BUILD.md</li>
            </ul>
          </section>
        </div>
      )}
    </div>
  );
};
