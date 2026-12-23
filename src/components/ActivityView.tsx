import React, { useEffect, useState } from 'react';
import { Activity, Download, Search } from 'lucide-react';
import { apiRequest, formatFullTimestamp } from '../lib/api';
import { ActivityItem } from '../types';

interface ActivityViewProps {
  onToast: (kind: 'success' | 'error' | 'info', message: string) => void;
  embedded?: boolean;
}

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'auth', label: 'Auth' },
  { id: 'security', label: 'Security' },
  { id: 'api', label: 'API' },
  { id: 'profile', label: 'Profile' },
  { id: 'settings', label: 'Settings' },
] as const;

export const ActivityView: React.FC<ActivityViewProps> = ({ onToast, embedded = false }) => {
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [category, setCategory] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async (activeCategory: string, q: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ category: activeCategory });
      if (q.trim()) params.set('q', q.trim());
      const res = await apiRequest<{ activity: ActivityItem[] }>(
        `/api/activity?${params.toString()}`
      );
      setItems(res.activity);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to load activity log.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void load(category, query);
    }, 180);
    return () => clearTimeout(timer);
  }, [category, query]);

  const exportCsv = () => {
    if (items.length === 0) {
      onToast('info', 'No activity records to export.');
      return;
    }
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = [
      ['Timestamp', 'Category', 'Action', 'Detail', 'Device'].join(','),
      ...items.map((a) =>
        [
          escape(a.createdAt),
          escape(a.category),
          escape(a.action),
          escape(a.detail),
          escape(a.deviceLabel),
        ].join(',')
      ),
    ].join('\n');

    const blob = new Blob([rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'velvora-activity-history.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onToast('success', 'Activity history exported as CSV.');
  };

  return (
    <div className="space-y-5 animate-velvora-enter">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {embedded ? (
            <h2 className="font-display text-lg font-semibold text-[#0F141E] dark:text-white">
              Security &amp; Account Activity Log
            </h2>
          ) : (
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F141E] dark:text-white">
              Activity History
            </h1>
          )}
          <p className="mt-1 text-xs text-[#5C6575] dark:text-[#8E98AA] sm:text-sm">
            Chronological audit log of sign-ins, security events, and workspace edits.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#E3E6EC] bg-white px-4 text-xs font-semibold text-[#0F141E] hover:bg-[#EFF1F5] dark:border-[#222938] dark:bg-[#131822] dark:text-[#F1F4F9] dark:hover:bg-[#1C2333]"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </button>
      </section>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#808999]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search events or devices"
            className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white pl-10 pr-4 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#131822] dark:text-white"
          />
        </div>

        <div className="flex gap-1 overflow-x-auto rounded-xl bg-[#E8EBF1] p-1 dark:bg-[#131822]">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`min-h-[38px] whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors ${
                category === c.id
                  ? 'bg-white text-[#0F141E] shadow-sm dark:bg-[#222938] dark:text-white'
                  : 'text-[#5C6575] hover:text-[#0F141E] dark:text-[#8E98AA] dark:hover:text-white'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-[#E3E6EC] bg-white dark:border-[#222938] dark:bg-[#131822]">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#5C6575] dark:text-[#8E98AA]">
            Loading activity log...
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Activity className="mx-auto h-8 w-8 text-[#8E98AA] opacity-60" />
            <p className="mt-3 text-sm font-medium text-[#0F141E] dark:text-white">
              No matching activity found
            </p>
            <p className="mt-1 text-xs text-[#5C6575] dark:text-[#8E98AA]">
              Try adjusting your search or category filter.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#ECEFF4] dark:divide-[#1F2636]">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-1.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span className="font-semibold text-[#0F141E] dark:text-white">
                      {item.action}
                    </span>
                    <span className="text-xs capitalize text-[#6E7787] dark:text-[#788296]">
                      · {item.category}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#5C6575] dark:text-[#8E98AA]">
                    {item.detail}
                  </p>
                </div>
                <div className="shrink-0 text-xs tabular-nums text-[#6E7787] dark:text-[#788296]">
                  <div>{formatFullTimestamp(item.createdAt)}</div>
                  <div className="sm:text-right">{item.deviceLabel}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
