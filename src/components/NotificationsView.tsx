import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, MailOpen, Plus, Trash2, X } from 'lucide-react';
import { apiRequest, formatRelativeTime } from '../lib/api';
import { NotificationItem } from '../types';

interface NotificationsViewProps {
  onUnreadCount: (count: number) => void;
  onToast: (kind: 'success' | 'error' | 'info', message: string) => void;
}

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'security', label: 'Security' },
  { id: 'api', label: 'API' },
  { id: 'system', label: 'System' },
] as const;

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  onUnreadCount,
  onToast,
}) => {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [composerOpen, setComposerOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState<'security' | 'system' | 'api' | 'account'>('system');
  const [submitting, setSubmitting] = useState(false);

  const load = async (activeFilter = filter) => {
    setLoading(true);
    try {
      const res = await apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>(
        `/api/notifications?filter=${encodeURIComponent(activeFilter)}`
      );
      setItems(res.notifications);
      onUnreadCount(res.unreadCount);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(filter);
  }, [filter]);

  const toggleRead = async (item: NotificationItem) => {
    try {
      const res = await apiRequest<{ notification: NotificationItem }>(
        `/api/notifications/${item.id}/read`,
        {
          method: 'PATCH',
          body: { read: !item.read },
        }
      );
      setItems((prev) =>
        filter === 'unread' && res.notification.read
          ? prev.filter((n) => n.id !== item.id)
          : prev.map((n) => (n.id === item.id ? res.notification : n))
      );
      const countRes = await apiRequest<{ unreadCount: number }>('/api/notifications?filter=all');
      onUnreadCount(countRes.unreadCount);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not update notification.');
    }
  };

  const markAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      onToast('success', 'All notifications marked as read.');
      await load(filter);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to mark all as read.');
    }
  };

  const removeItem = async (id: string) => {
    try {
      await apiRequest(`/api/notifications/${id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((n) => n.id !== id));
      const countRes = await apiRequest<{ unreadCount: number }>('/api/notifications?filter=all');
      onUnreadCount(countRes.unreadCount);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const createAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/notifications', {
        method: 'POST',
        body: { title, message, category },
      });
      setTitle('');
      setMessage('');
      setCategory('system');
      setComposerOpen(false);
      onToast('success', 'Notification added to your inbox.');
      await load(filter);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to create alert.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-velvora-enter">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F141E] dark:text-white">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-[#5C6575] dark:text-[#8E98AA]">
            Security alerts, API events, and personal reminders.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E3E6EC] bg-white px-3.5 text-xs font-semibold text-[#394253] hover:bg-[#EFF1F5] dark:border-[#222938] dark:bg-[#131822] dark:text-[#C5CCD9] dark:hover:bg-[#1C2333]"
          >
            <CheckCheck className="h-4 w-4" />
            Mark all read
          </button>
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#2451F5] px-4 text-xs font-semibold text-white hover:bg-[#1D42CC] dark:bg-[#4C74FF]"
          >
            <Plus className="h-4 w-4" />
            New alert
          </button>
        </div>
      </section>

      {/* Filter Segmented Bar */}
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-[#E8EBF1] p-1 dark:bg-[#131822]">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`min-h-[40px] flex-1 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors ${
              filter === f.id
                ? 'bg-white text-[#0F141E] shadow-sm dark:bg-[#222938] dark:text-white'
                : 'text-[#5C6575] hover:text-[#0F141E] dark:text-[#8E98AA] dark:hover:text-white'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Inbox List */}
      <section className="overflow-hidden rounded-2xl border border-[#E3E6EC] bg-white dark:border-[#222938] dark:bg-[#131822]">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#5C6575] dark:text-[#8E98AA]">
            Loading notifications...
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Bell className="mx-auto h-8 w-8 text-[#8E98AA] opacity-60" />
            <p className="mt-3 text-sm font-medium text-[#0F141E] dark:text-white">
              You are all caught up
            </p>
            <p className="mt-1 text-xs text-[#5C6575] dark:text-[#8E98AA]">
              No notifications match this filter.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#ECEFF4] dark:divide-[#1F2636]">
            {items.map((item) => (
              <li
                key={item.id}
                className={`p-4 transition-colors sm:p-5 ${
                  !item.read ? 'bg-[#2451F5]/[0.03] dark:bg-[#4C74FF]/[0.05]' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6E7787] dark:text-[#788296]">
                      <span className="capitalize">{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className={item.read ? '' : 'font-semibold text-[#2451F5] dark:text-[#6F90FF]'}>
                        {item.read ? 'Read' : 'Unread'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatRelativeTime(item.createdAt)}</span>
                    </div>
                    <h2 className="mt-1 text-sm font-semibold text-[#0F141E] dark:text-white">
                      {item.title}
                    </h2>
                    <p className="mt-1 text-sm leading-relaxed text-[#4C5566] dark:text-[#A4ADBE]">
                      {item.message}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleRead(item)}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#5C6575] hover:bg-[#EFF1F5] dark:text-[#8E98AA] dark:hover:bg-[#1F2739]"
                      title={item.read ? 'Mark as unread' : 'Mark as read'}
                      aria-label={item.read ? 'Mark as unread' : 'Mark as read'}
                    >
                      <MailOpen className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                      title="Delete notification"
                      aria-label="Delete notification"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {composerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setComposerOpen(false)}
        >
          <form
            onSubmit={createAlert}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl border border-[#E3E6EC] bg-white p-6 shadow-2xl dark:border-[#222938] dark:bg-[#131822] sm:rounded-2xl"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#D5DAE3] dark:bg-[#2E374B] sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#0F141E] dark:text-white">
                Create alert reminder
              </h2>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#5C6575] hover:bg-[#EFF1F5] dark:text-[#8E98AA] dark:hover:bg-[#1C2333]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Rotate production API key"
                  className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as 'security' | 'system' | 'api' | 'account')
                  }
                  className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                >
                  <option value="system">System</option>
                  <option value="security">Security</option>
                  <option value="api">API</option>
                  <option value="account">Account</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                  Message
                </label>
                <textarea
                  rows={3}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Schedule credential rotation before next release."
                  className="w-full rounded-xl border border-[#D8DCE5] bg-white p-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                />
              </div>
            </div>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-[#D8DCE5] text-xs font-semibold text-[#394253] hover:bg-[#EFF1F5] dark:border-[#283145] dark:text-[#C5CCD9] dark:hover:bg-[#1C2333]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] flex-1 rounded-xl bg-[#2451F5] text-xs font-semibold text-white hover:bg-[#1D42CC] disabled:opacity-60 dark:bg-[#4C74FF]"
              >
                {submitting ? 'Adding...' : 'Send alert'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
