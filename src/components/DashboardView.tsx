import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Circle,
  KeyRound,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest, formatRelativeTime } from '../lib/api';
import { DashboardData, NavTab, UserProfile } from '../types';
import { PWAInstallButton } from './VelvoraBrand';

interface DashboardViewProps {
  user: UserProfile;
  resolvedTheme: 'dark' | 'light';
  onNavigate: (tab: NavTab, section?: string) => void;
  onUnreadCount: (count: number) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  resolvedTheme,
  onNavigate,
  onUnreadCount,
}) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DashboardData>('/api/dashboard');
      setData(res);
      onUnreadCount(res.stats.unreadNotifications);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const firstName = user.displayName.split(' ')[0] || 'there';

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-velvora-enter">
        <div className="h-20 rounded-2xl bg-[#E8EBF1]/70 dark:bg-[#131822]" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-[#E8EBF1]/70 dark:bg-[#131822]" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-[#E8EBF1]/70 dark:bg-[#131822]" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
        <p>{error}</p>
        <button
          type="button"
          onClick={load}
          className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
        >
          <RefreshCw className="h-4 w-4" />
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const axisColor = resolvedTheme === 'dark' ? '#7D8799' : '#687387';
  const gridColor = resolvedTheme === 'dark' ? '#1E2534' : '#ECEFF4';
  const barColor = resolvedTheme === 'dark' ? '#4C74FF' : '#2451F5';

  const setupSteps = [
    {
      id: 'waba',
      label: 'Authorized WhatsApp Business account connected',
      done: data.stats.whatsappConnected > 0,
      action: () => onNavigate('security', 'whatsapp'),
    },
    {
      id: '2fa',
      label: 'Two-factor authenticator enabled',
      done: data.stats.twoFactorActive,
      action: () => onNavigate('account', 'security'),
    },
    {
      id: 'api',
      label: 'API endpoint verified reachable',
      done: data.stats.reachableApis > 0,
      action: () => onNavigate('apis'),
    },
    {
      id: 'alerts',
      label: 'All notifications reviewed',
      done: data.stats.unreadNotifications === 0,
      action: () => onNavigate('alerts'),
    },
  ];
  const completedSteps = setupSteps.filter((s) => s.done).length;
  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - completedSteps / setupSteps.length);

  return (
    <div className="space-y-6 animate-velvora-enter">
      {/* Header Row */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#5C6575] dark:text-[#8E98AA]">
            {new Date().toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-[#0F141E] dark:text-white sm:text-3xl">
            Welcome back, {firstName}
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={load}
            className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border border-[#E3E6EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#394253] transition-colors hover:bg-[#EFF1F5] dark:border-[#222938] dark:bg-[#131822] dark:text-[#C5CCD9] dark:hover:bg-[#1C2333]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onNavigate('security', 'incidents')}
            className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-[#2451F5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1D42CC] dark:bg-[#4C74FF] dark:hover:bg-[#3A63F5]"
          >
            <Plus className="h-4 w-4" />
            Log incident
          </button>
        </div>
      </section>

      {/* Install prompt when not yet installed in standalone mode */}
      <PWAInstallButton variant="card" />

      {/* 4-Column WhatsApp Security Overview */}
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4 lg:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('security', 'whatsapp')}
          className="group rounded-2xl border border-[#E3E6EC] bg-white p-4 text-left transition-colors hover:border-[#C8CFE0] dark:border-[#222938] dark:bg-[#131822] dark:hover:border-[#344057]"
        >
          <div className="flex items-center justify-between text-xs text-[#5C6575] dark:text-[#8E98AA]">
            <span>WhatsApp accounts</span>
            <MessageSquare className="h-4 w-4 text-[#808999] group-hover:text-[#2451F5] dark:group-hover:text-[#6F90FF]" />
          </div>
          <div className="mt-3 font-display text-2xl font-semibold tabular-nums text-[#0F141E] dark:text-white">
            {data.stats.whatsappConnected}/{data.stats.whatsappTotal}
          </div>
          <div className="mt-1 text-xs text-[#6E7787] dark:text-[#788296]">
            {data.stats.whatsappErrors > 0
              ? `${data.stats.whatsappErrors} need attention`
              : 'Connected & verified'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('security', 'incidents')}
          className="group rounded-2xl border border-[#E3E6EC] bg-white p-4 text-left transition-colors hover:border-[#C8CFE0] dark:border-[#222938] dark:bg-[#131822] dark:hover:border-[#344057]"
        >
          <div className="flex items-center justify-between text-xs text-[#5C6575] dark:text-[#8E98AA]">
            <span>Open incidents</span>
            <ShieldAlert
              className={`h-4 w-4 ${
                data.stats.highCriticalIncidents > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-[#808999] group-hover:text-[#2451F5] dark:group-hover:text-[#6F90FF]'
              }`}
            />
          </div>
          <div className="mt-3 font-display text-2xl font-semibold tabular-nums text-[#0F141E] dark:text-white">
            {data.stats.openIncidents}
          </div>
          <div className="mt-1 text-xs text-[#6E7787] dark:text-[#788296]">
            {data.stats.highCriticalIncidents > 0
              ? `${data.stats.highCriticalIncidents} high/critical`
              : 'Manual review log'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('apis')}
          className="group rounded-2xl border border-[#E3E6EC] bg-white p-4 text-left transition-colors hover:border-[#C8CFE0] dark:border-[#222938] dark:bg-[#131822] dark:hover:border-[#344057]"
        >
          <div className="flex items-center justify-between text-xs text-[#5C6575] dark:text-[#8E98AA]">
            <span>API health</span>
            <KeyRound className="h-4 w-4 text-[#808999] group-hover:text-[#2451F5] dark:group-hover:text-[#6F90FF]" />
          </div>
          <div className="mt-3 font-display text-2xl font-semibold tabular-nums text-[#0F141E] dark:text-white">
            {data.stats.reachableApis}/{data.stats.configuredApis}
          </div>
          <div className="mt-1 text-xs text-[#6E7787] dark:text-[#788296]">
            {data.stats.errorApis > 0
              ? `${data.stats.errorApis} unreachable`
              : 'Diagnostics & keys'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('account', 'security')}
          className="group rounded-2xl border border-[#E3E6EC] bg-white p-4 text-left transition-colors hover:border-[#C8CFE0] dark:border-[#222938] dark:bg-[#131822] dark:hover:border-[#344057]"
        >
          <div className="flex items-center justify-between text-xs text-[#5C6575] dark:text-[#8E98AA]">
            <span>Security &amp; 2FA</span>
            <ShieldCheck
              className={`h-4 w-4 ${
                data.stats.twoFactorActive
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            />
          </div>
          <div className="mt-3 font-display text-xl font-semibold text-[#0F141E] dark:text-white">
            {data.stats.twoFactorActive ? 'Protected' : '2FA off'}
          </div>
          <div className="mt-1 text-xs text-[#6E7787] dark:text-[#788296]">
            {data.stats.activeSessions} active session{data.stats.activeSessions === 1 ? '' : 's'}
          </div>
        </button>
      </section>

      {/* Rule-Based Security Advisories */}
      {data.securityFindings.length > 0 && (
        <section className="rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#0F141E] dark:text-white">
              Security advisories
            </h2>
            <span className="text-xs text-[#6E7787] dark:text-[#788296]">
              {data.securityFindings.length} item{data.securityFindings.length === 1 ? '' : 's'}
            </span>
          </div>
          <ul className="divide-y divide-[#ECEFF4] dark:divide-[#1F2636]">
            {data.securityFindings.map((finding) => (
              <li key={finding.id}>
                <button
                  type="button"
                  onClick={() => onNavigate(finding.actionTab, finding.actionSection)}
                  className="flex min-h-[48px] w-full items-start justify-between gap-3 py-3 text-left transition-colors hover:opacity-80 first:pt-1 last:pb-0"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        finding.severity === 'critical'
                          ? 'text-red-600 dark:text-red-400'
                          : finding.severity === 'warning'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[#2451F5] dark:text-[#6F90FF]'
                      }`}
                    />
                    <div>
                      <div className="text-sm font-medium text-[#0F141E] dark:text-white">
                        {finding.title}
                      </div>
                      <p className="mt-0.5 text-xs text-[#5C6575] dark:text-[#8E98AA]">
                        {finding.detail}
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-[#9AA3B2]" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Account Setup & Quick Actions */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822] lg:col-span-7">
          <div className="flex items-center gap-4">
            <div className="relative h-16 w-16 shrink-0">
              <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden="true">
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke={resolvedTheme === 'dark' ? '#1F2636' : '#E8EBF1'}
                  strokeWidth="5"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke={barColor}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center font-display text-sm font-semibold tabular-nums text-[#0F141E] dark:text-white">
                {completedSteps}/{setupSteps.length}
              </div>
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F141E] dark:text-white">
                Account checklist
              </h2>
              <p className="mt-0.5 text-xs text-[#5C6575] dark:text-[#8E98AA]">
                {completedSteps === setupSteps.length
                  ? 'Every recommended workspace step is complete.'
                  : `${setupSteps.length - completedSteps} step(s) left to finish securing your account.`}
              </p>
            </div>
          </div>

          <ul className="mt-4 divide-y divide-[#ECEFF4] dark:divide-[#1F2636]">
            {setupSteps.map((step) => (
              <li key={step.id}>
                <button
                  type="button"
                  onClick={step.action}
                  className="flex min-h-[44px] w-full items-center justify-between gap-3 py-2 text-left text-xs transition-colors hover:text-[#2451F5] dark:hover:text-[#7899FF]"
                >
                  <span className="flex items-center gap-2.5">
                    {step.done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-[#9AA3B2] dark:text-[#5E687B]" />
                    )}
                    <span
                      className={
                        step.done
                          ? 'text-[#5C6575] dark:text-[#8E98AA]'
                          : 'font-medium text-[#0F141E] dark:text-white'
                      }
                    >
                      {step.label}
                    </span>
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#9AA3B2]" />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822] lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-[#0F141E] dark:text-white">
            Quick actions
          </h2>
          <p className="mt-0.5 text-xs text-[#5C6575] dark:text-[#8E98AA]">
            Jump directly to key mobile workflows.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {([
              { label: 'WhatsApp WABA', sub: 'Authorized APIs', icon: MessageSquare, tab: 'security' as NavTab, sec: 'whatsapp' },
              { label: 'Official Report', sub: 'WhatsApp links', icon: ShieldAlert, tab: 'security' as NavTab, sec: 'channels' },
              { label: '2FA & OTP', sub: 'TOTP / Email / TG', icon: ShieldCheck, tab: 'account' as NavTab, sec: 'security' },
              { label: 'Android APK', sub: 'Build guide', icon: Smartphone, tab: 'account' as NavTab, sec: 'android' },
            ]).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onNavigate(item.tab, item.sec)}
                  className="flex min-h-[76px] flex-col items-start justify-between rounded-xl border border-[#ECEFF4] bg-[#F8F9FB] p-3.5 text-left transition-colors hover:border-[#2451F5]/40 hover:bg-[#EFF2FA] dark:border-[#1F2636] dark:bg-[#0E131D] dark:hover:border-[#4C74FF]/40 dark:hover:bg-[#151D2C]"
                >
                  <Icon className="h-4 w-4 text-[#2451F5] dark:text-[#6F90FF]" />
                  <div>
                    <div className="text-xs font-semibold text-[#0F141E] dark:text-white">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-[#6E7787] dark:text-[#788296]">
                      {item.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Content Split */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 7-Day Activity Chart */}
        <div className="rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822] lg:col-span-7">
          <div className="mb-5 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F141E] dark:text-white">
                Weekly activity
              </h2>
              <p className="mt-0.5 text-xs text-[#5C6575] dark:text-[#8E98AA]">
                {data.stats.totalActivity} recorded account events
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('security', 'activity')}
              className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap text-xs font-medium text-[#2451F5] hover:underline dark:text-[#6F90FF]"
            >
              View log
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.activitySeries} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: axisColor, fontSize: 12 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: axisColor, fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: resolvedTheme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(15,20,30,0.04)' }}
                  contentStyle={{
                    backgroundColor: resolvedTheme === 'dark' ? '#1A202E' : '#FFFFFF',
                    borderColor: resolvedTheme === 'dark' ? '#2A3347' : '#E3E6EC',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: resolvedTheme === 'dark' ? '#F1F4F9' : '#0F141E',
                  }}
                />
                <Bar dataKey="events" name="Events" fill={barColor} radius={[6, 6, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Alerts */}
        <div className="flex flex-col rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822] lg:col-span-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#0F141E] dark:text-white">
              Recent alerts
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap text-xs font-medium text-[#2451F5] hover:underline dark:text-[#6F90FF]"
            >
              See all
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {data.recentNotifications.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-8 text-center text-xs text-[#5C6575] dark:text-[#8E98AA]">
              <Bell className="mb-2 h-6 w-6 opacity-50" />
              No notifications yet.
            </div>
          ) : (
            <ul className="divide-y divide-[#ECEFF4] dark:divide-[#1F2636]">
              {data.recentNotifications.map((item) => (
                <li key={item.id} className="py-3 first:pt-1 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#0F141E] dark:text-white">
                        {item.title}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-[#5C6575] dark:text-[#8E98AA]">
                        {item.message}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] tabular-nums text-[#6E7787] dark:text-[#788296]">
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] capitalize text-[#6E7787] dark:text-[#788296]">
                    {item.category} · {item.read ? 'Read' : 'Unread'}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Recent Activity Log */}
      <section className="rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822]">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#6E7787] dark:text-[#8E98AA]" />
            <h2 className="font-display text-base font-semibold text-[#0F141E] dark:text-white">
              Recent activity
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('security', 'activity')}
            className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap text-xs font-medium text-[#2451F5] hover:underline dark:text-[#6F90FF]"
          >
            Full history
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <ul className="divide-y divide-[#ECEFF4] dark:divide-[#1F2636]">
          {data.recentActivity.map((event) => (
            <li
              key={event.id}
              className="flex flex-col gap-1 py-3 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-[#0F141E] dark:text-white">
                  {event.action}
                </div>
                <div className="mt-0.5 truncate text-xs text-[#5C6575] dark:text-[#8E98AA]">
                  {event.detail}
                </div>
              </div>
              <div className="shrink-0 text-xs tabular-nums text-[#6E7787] dark:text-[#788296]">
                {event.deviceLabel} · {formatRelativeTime(event.createdAt)}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
