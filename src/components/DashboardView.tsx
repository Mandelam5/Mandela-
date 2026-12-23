import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Bell,
  KeyRound,
  Plus,
  RefreshCw,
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
  onNavigate: (tab: NavTab, accountSection?: 'profile' | 'security' | 'preferences' | 'android') => void;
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
            onClick={() => onNavigate('apis')}
            className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-[#2451F5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1D42CC] dark:bg-[#4C74FF] dark:hover:bg-[#3A63F5]"
          >
            <Plus className="h-4 w-4" />
            Add API
          </button>
        </div>
      </section>

      {/* Install prompt when not yet installed in standalone mode */}
      <PWAInstallButton variant="card" />

      {/* 4-Column Metric Strip */}
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4 lg:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('account', 'security')}
          className="group rounded-2xl border border-[#E3E6EC] bg-white p-4 text-left transition-colors hover:border-[#C8CFE0] dark:border-[#222938] dark:bg-[#131822] dark:hover:border-[#344057]"
        >
          <div className="flex items-center justify-between text-xs text-[#5C6575] dark:text-[#8E98AA]">
            <span>Active sessions</span>
            <Smartphone className="h-4 w-4 text-[#808999] group-hover:text-[#2451F5] dark:group-hover:text-[#6F90FF]" />
          </div>
          <div className="mt-3 font-display text-2xl font-semibold tabular-nums text-[#0F141E] dark:text-white">
            {data.stats.activeSessions}
          </div>
          <div className="mt-1 text-xs text-[#6E7787] dark:text-[#788296]">
            Manage devices
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('apis')}
          className="group rounded-2xl border border-[#E3E6EC] bg-white p-4 text-left transition-colors hover:border-[#C8CFE0] dark:border-[#222938] dark:bg-[#131822] dark:hover:border-[#344057]"
        >
          <div className="flex items-center justify-between text-xs text-[#5C6575] dark:text-[#8E98AA]">
            <span>API endpoints</span>
            <KeyRound className="h-4 w-4 text-[#808999] group-hover:text-[#2451F5] dark:group-hover:text-[#6F90FF]" />
          </div>
          <div className="mt-3 font-display text-2xl font-semibold tabular-nums text-[#0F141E] dark:text-white">
            {data.stats.configuredApis}
          </div>
          <div className="mt-1 text-xs text-[#6E7787] dark:text-[#788296]">
            {data.stats.reachableApis} verified reachable
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('alerts')}
          className="group rounded-2xl border border-[#E3E6EC] bg-white p-4 text-left transition-colors hover:border-[#C8CFE0] dark:border-[#222938] dark:bg-[#131822] dark:hover:border-[#344057]"
        >
          <div className="flex items-center justify-between text-xs text-[#5C6575] dark:text-[#8E98AA]">
            <span>Unread alerts</span>
            <Bell className="h-4 w-4 text-[#808999] group-hover:text-[#2451F5] dark:group-hover:text-[#6F90FF]" />
          </div>
          <div className="mt-3 font-display text-2xl font-semibold tabular-nums text-[#0F141E] dark:text-white">
            {data.stats.unreadNotifications}
          </div>
          <div className="mt-1 text-xs text-[#6E7787] dark:text-[#788296]">
            Open inbox
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('account', 'security')}
          className="group rounded-2xl border border-[#E3E6EC] bg-white p-4 text-left transition-colors hover:border-[#C8CFE0] dark:border-[#222938] dark:bg-[#131822] dark:hover:border-[#344057]"
        >
          <div className="flex items-center justify-between text-xs text-[#5C6575] dark:text-[#8E98AA]">
            <span>Two-factor auth</span>
            <ShieldCheck
              className={`h-4 w-4 ${
                data.stats.twoFactorActive
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            />
          </div>
          <div className="mt-3 font-display text-xl font-semibold text-[#0F141E] dark:text-white">
            {data.stats.twoFactorActive ? 'Enabled' : 'Not set'}
          </div>
          <div className="mt-1 text-xs text-[#6E7787] dark:text-[#788296]">
            {data.stats.twoFactorActive ? 'TOTP active' : 'Tap to protect'}
          </div>
        </button>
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
              onClick={() => onNavigate('activity')}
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
            onClick={() => onNavigate('activity')}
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
