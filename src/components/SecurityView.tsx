import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest, formatFullTimestamp, formatRelativeTime } from '../lib/api';
import {
  IncidentCategory,
  IncidentSeverity,
  IncidentStatus,
  SecurityIncident,
  SecuritySection,
  WhatsAppAccount,
} from '../types';
import { ActivityView } from './ActivityView';

interface SecurityViewProps {
  initialSection: SecuritySection;
  onToast: (kind: 'success' | 'error' | 'info', message: string) => void;
}

const OFFICIAL_CHANNELS = [
  {
    title: 'Report abuse, spam, or scams on WhatsApp',
    org: 'WhatsApp Help Center',
    description:
      'Official step-by-step instructions to report suspicious accounts or messages directly inside WhatsApp.',
    url: 'https://faq.whatsapp.com/450712046910326',
  },
  {
    title: 'Staying safe & protecting your account',
    org: 'WhatsApp Help Center',
    description:
      'Guidance on two-step verification, recognizing phishing attempts, and securing linked devices.',
    url: 'https://faq.whatsapp.com/1142481766359885',
  },
  {
    title: 'Contact WhatsApp Support',
    org: 'Official Support Portal',
    description:
      'Submit official account inquiries, compromised-account recovery requests, or business support tickets.',
    url: 'https://www.whatsapp.com/contact/',
  },
  {
    title: 'Meta Business Security Center',
    org: 'Meta Business Help',
    description:
      'Manage Business Portfolio permissions, System User tokens, and account integrity reviews.',
    url: 'https://www.facebook.com/business/help',
  },
  {
    title: 'WhatsApp Business Cloud API Documentation',
    org: 'Meta for Developers',
    description:
      'Official API reference for authorized webhook signatures, token rotation, and quality ratings.',
    url: 'https://developers.facebook.com/docs/whatsapp/cloud-api',
  },
] as const;

const SEVERITY_STYLES: Record<IncidentSeverity, string> = {
  low: 'text-[#5C6575] dark:text-[#9AA4B5]',
  medium: 'text-amber-700 dark:text-amber-400',
  high: 'text-orange-700 dark:text-orange-400',
  critical: 'text-red-700 dark:text-red-400',
};

const CATEGORY_LABELS: Record<IncidentCategory, string> = {
  phishing: 'Phishing',
  impersonation: 'Impersonation',
  unauthorized_access: 'Unauthorized access',
  spam_abuse: 'Spam / Abuse',
  suspicious_api: 'Suspicious API activity',
  other: 'Other',
};

interface IncidentEditor {
  title: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  referenceContact: string;
  description: string;
  evidenceRef: string;
  whatsappAccountId: string;
}

const EMPTY_INCIDENT: IncidentEditor = {
  title: '',
  category: 'phishing',
  severity: 'medium',
  referenceContact: '',
  description: '',
  evidenceRef: '',
  whatsappAccountId: '',
};

interface WabaEditor {
  id: string | null;
  label: string;
  displayPhoneNumber: string;
  phoneNumberId: string;
  wabaId: string;
  apiVersion: string;
  accessToken: string;
  keepExistingToken: boolean;
}

const EMPTY_WABA: WabaEditor = {
  id: null,
  label: '',
  displayPhoneNumber: '',
  phoneNumberId: '',
  wabaId: '',
  apiVersion: 'v21.0',
  accessToken: '',
  keepExistingToken: false,
};

export const SecurityView: React.FC<SecurityViewProps> = ({ initialSection, onToast }) => {
  const [section, setSection] = useState<SecuritySection>(initialSection);

  // Incidents state
  const [incidents, setIncidents] = useState<SecurityIncident[]>([]);
  const [incidentsLoading, setIncidentsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [newIncident, setNewIncident] = useState<IncidentEditor | null>(null);
  const [savingIncident, setSavingIncident] = useState(false);
  const [reviewing, setReviewing] = useState<SecurityIncident | null>(null);
  const [reviewStatus, setReviewStatus] = useState<IncidentStatus>('under_review');
  const [reviewSeverity, setReviewSeverity] = useState<IncidentSeverity>('medium');
  const [reviewNotes, setReviewNotes] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  // WhatsApp accounts state
  const [accounts, setAccounts] = useState<WhatsAppAccount[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [wabaEditor, setWabaEditor] = useState<WabaEditor | null>(null);
  const [savingWaba, setSavingWaba] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const loadIncidents = async (status = statusFilter, severity = severityFilter, q = searchQuery) => {
    setIncidentsLoading(true);
    try {
      const params = new URLSearchParams({ status, severity });
      if (q.trim()) params.set('q', q.trim());
      const res = await apiRequest<{ incidents: SecurityIncident[] }>(
        `/api/security/incidents?${params.toString()}`
      );
      setIncidents(res.incidents);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to load security incidents.');
    } finally {
      setIncidentsLoading(false);
    }
  };

  const loadAccounts = async () => {
    setAccountsLoading(true);
    try {
      const res = await apiRequest<{ accounts: WhatsAppAccount[] }>('/api/whatsapp/accounts');
      setAccounts(res.accounts);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to load WhatsApp accounts.');
    } finally {
      setAccountsLoading(false);
    }
  };

  useEffect(() => {
    void loadAccounts();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadIncidents(statusFilter, severityFilter, searchQuery);
    }, 150);
    return () => clearTimeout(t);
  }, [statusFilter, severityFilter, searchQuery]);

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIncident) return;
    setSavingIncident(true);
    try {
      const res = await apiRequest<{ incident: SecurityIncident }>('/api/security/incidents', {
        method: 'POST',
        body: {
          ...newIncident,
          whatsappAccountId: newIncident.whatsappAccountId || null,
        },
      });
      setIncidents((prev) => [res.incident, ...prev]);
      setNewIncident(null);
      onToast('success', 'Incident logged for manual review.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to log incident.');
    } finally {
      setSavingIncident(false);
    }
  };

  const openReview = (item: SecurityIncident) => {
    setReviewing(item);
    setReviewStatus(item.status);
    setReviewSeverity(item.severity);
    setReviewNotes(item.reviewNotes);
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewing) return;
    setSavingReview(true);
    try {
      const res = await apiRequest<{ incident: SecurityIncident }>(
        `/api/security/incidents/${reviewing.id}`,
        {
          method: 'PATCH',
          body: {
            status: reviewStatus,
            severity: reviewSeverity,
            reviewNotes,
          },
        }
      );
      setIncidents((prev) => prev.map((i) => (i.id === res.incident.id ? res.incident : i)));
      setReviewing(null);
      onToast('success', 'Review status updated.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update review.');
    } finally {
      setSavingReview(false);
    }
  };

  const handleDeleteIncident = async (item: SecurityIncident) => {
    try {
      await apiRequest(`/api/security/incidents/${item.id}`, { method: 'DELETE' });
      setIncidents((prev) => prev.filter((i) => i.id !== item.id));
      onToast('info', 'Incident record removed.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const openEditWaba = (acc: WhatsAppAccount) => {
    setWabaEditor({
      id: acc.id,
      label: acc.label,
      displayPhoneNumber: acc.displayPhoneNumber,
      phoneNumberId: acc.phoneNumberId,
      wabaId: acc.wabaId,
      apiVersion: acc.apiVersion,
      accessToken: '',
      keepExistingToken: acc.hasToken,
    });
  };

  const handleSaveWaba = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wabaEditor) return;
    setSavingWaba(true);
    try {
      if (wabaEditor.id) {
        const res = await apiRequest<{ account: WhatsAppAccount }>(
          `/api/whatsapp/accounts/${wabaEditor.id}`,
          {
            method: 'PATCH',
            body: {
              label: wabaEditor.label,
              displayPhoneNumber: wabaEditor.displayPhoneNumber,
              phoneNumberId: wabaEditor.phoneNumberId,
              wabaId: wabaEditor.wabaId,
              apiVersion: wabaEditor.apiVersion,
              accessToken: wabaEditor.keepExistingToken ? undefined : wabaEditor.accessToken,
              keepExistingToken: wabaEditor.keepExistingToken,
            },
          }
        );
        setAccounts((prev) => prev.map((a) => (a.id === res.account.id ? res.account : a)));
        onToast('success', `${res.account.label} updated.`);
      } else {
        const res = await apiRequest<{ account: WhatsAppAccount }>('/api/whatsapp/accounts', {
          method: 'POST',
          body: {
            label: wabaEditor.label,
            displayPhoneNumber: wabaEditor.displayPhoneNumber,
            phoneNumberId: wabaEditor.phoneNumberId,
            wabaId: wabaEditor.wabaId,
            apiVersion: wabaEditor.apiVersion,
            accessToken: wabaEditor.accessToken,
          },
        });
        setAccounts((prev) => [res.account, ...prev]);
        onToast('success', `${res.account.label} registered.`);
      }
      setWabaEditor(null);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save WhatsApp account.');
    } finally {
      setSavingWaba(false);
    }
  };

  const handleCheckWaba = async (acc: WhatsAppAccount) => {
    setCheckingId(acc.id);
    try {
      const res = await apiRequest<{ account: WhatsAppAccount; error?: string }>(
        `/api/whatsapp/accounts/${acc.id}/check`,
        { method: 'POST' }
      );
      setAccounts((prev) => prev.map((a) => (a.id === res.account.id ? res.account : a)));
      if (res.error) {
        onToast('error', `${acc.label}: ${res.error}`);
      } else {
        onToast('success', `${acc.label} connected via Meta Graph API.`);
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Connection check failed.');
    } finally {
      setCheckingId(null);
    }
  };

  const handleDeleteWaba = async (acc: WhatsAppAccount) => {
    try {
      await apiRequest(`/api/whatsapp/accounts/${acc.id}`, { method: 'DELETE' });
      setAccounts((prev) => prev.filter((a) => a.id !== acc.id));
      onToast('info', `${acc.label} removed.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Remove failed.');
    }
  };

  return (
    <div className="space-y-6 animate-velvora-enter">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F141E] dark:text-white">
            Security Center
          </h1>
          <p className="mt-1 text-sm text-[#5C6575] dark:text-[#8E98AA]">
            Manage authorized WhatsApp Business integrations, review incidents, and access official reporting channels.
          </p>
        </div>
        {section === 'incidents' && (
          <button
            type="button"
            onClick={() => setNewIncident({ ...EMPTY_INCIDENT })}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#2451F5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1D42CC] dark:bg-[#4C74FF] dark:hover:bg-[#3A63F5]"
          >
            <Plus className="h-4 w-4" />
            Log incident
          </button>
        )}
        {section === 'whatsapp' && (
          <button
            type="button"
            onClick={() => setWabaEditor({ ...EMPTY_WABA })}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#2451F5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1D42CC] dark:bg-[#4C74FF] dark:hover:bg-[#3A63F5]"
          >
            <Plus className="h-4 w-4" />
            Connect account
          </button>
        )}
      </section>

      {/* Sub-navigation Tabs */}
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-[#E8EBF1] p-1 dark:bg-[#131822]">
        {([
          { id: 'incidents', label: 'Incidents' },
          { id: 'whatsapp', label: 'WhatsApp Accounts' },
          { id: 'activity', label: 'Activity Log' },
          { id: 'channels', label: 'Official Channels' },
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

      {/* INCIDENTS & MANUAL REVIEW */}
      {section === 'incidents' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-xs">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#808999]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search incidents or contacts"
                className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white pl-10 pr-4 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#131822] dark:text-white"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="min-h-[40px] rounded-xl border border-[#D8DCE5] bg-white px-3 text-xs font-medium text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#131822] dark:text-white"
              >
                <option value="all">All statuses</option>
                <option value="open">Open</option>
                <option value="under_review">Under review</option>
                <option value="resolved">Resolved</option>
                <option value="dismissed">Dismissed</option>
              </select>
              <select
                aria-label="Filter by severity"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="min-h-[40px] rounded-xl border border-[#D8DCE5] bg-white px-3 text-xs font-medium text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#131822] dark:text-white"
              >
                <option value="all">All severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <section className="overflow-hidden rounded-2xl border border-[#E3E6EC] bg-white dark:border-[#222938] dark:bg-[#131822]">
            {incidentsLoading ? (
              <div className="p-8 text-center text-xs text-[#5C6575] dark:text-[#8E98AA]">
                Loading incident log...
              </div>
            ) : incidents.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <Shield className="mx-auto h-8 w-8 text-[#8E98AA] opacity-60" />
                <h2 className="mt-3 font-display text-base font-semibold text-[#0F141E] dark:text-white">
                  No documented incidents
                </h2>
                <p className="mx-auto mt-1 max-w-md text-xs text-[#5C6575] dark:text-[#8E98AA]">
                  Record suspected phishing, impersonation, spam, or suspicious API activity for manual review. Use the Official Channels tab to report abuse directly to WhatsApp.
                </p>
                <button
                  type="button"
                  onClick={() => setNewIncident({ ...EMPTY_INCIDENT })}
                  className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2451F5] px-4 text-xs font-semibold text-white hover:bg-[#1D42CC] dark:bg-[#4C74FF]"
                >
                  <Plus className="h-4 w-4" />
                  Record first incident
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#ECEFF4] dark:divide-[#1F2636]">
                {incidents.map((item) => (
                  <li key={item.id} className="p-4 sm:p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className={`text-xs font-semibold uppercase tracking-wide ${SEVERITY_STYLES[item.severity]}`}>
                            {item.severity}
                          </span>
                          <span className="text-xs text-[#6E7787] dark:text-[#788296]">·</span>
                          <span className="text-xs text-[#5C6575] dark:text-[#8E98AA]">
                            {CATEGORY_LABELS[item.category]}
                          </span>
                          <span className="text-xs text-[#6E7787] dark:text-[#788296]">·</span>
                          <span className="text-xs font-medium capitalize text-[#2451F5] dark:text-[#7899FF]">
                            {item.status.replace('_', ' ')}
                          </span>
                        </div>
                        <h3 className="mt-1.5 font-display text-base font-semibold text-[#0F141E] dark:text-white">
                          {item.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#5C6575] dark:text-[#8E98AA]">
                          {item.description}
                        </p>
                        {(item.referenceContact || item.evidenceRef) && (
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#6E7787] dark:text-[#788296]">
                            {item.referenceContact && (
                              <span>Reference: <span className="font-mono text-[#394253] dark:text-[#C5CCD9]">{item.referenceContact}</span></span>
                            )}
                            {item.evidenceRef && (
                              <span>Evidence note: {item.evidenceRef}</span>
                            )}
                          </div>
                        )}
                        {item.reviewNotes && (
                          <div className="mt-2.5 rounded-xl border border-[#ECEFF4] bg-[#F8F9FB] px-3 py-2 text-xs text-[#394253] dark:border-[#1F2636] dark:bg-[#0E131D] dark:text-[#C5CCD9]">
                            <span className="font-medium">Review notes:</span> {item.reviewNotes}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
                        <span className="text-[11px] tabular-nums text-[#6E7787] dark:text-[#788296]">
                          {formatFullTimestamp(item.updatedAt)}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openReview(item)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E3E6EC] px-3 text-xs font-semibold text-[#0F141E] hover:bg-[#EFF1F5] dark:border-[#283145] dark:text-[#F1F4F9] dark:hover:bg-[#1C2333]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Review
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteIncident(item)}
                            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#E3E6EC] text-red-600 hover:bg-red-50 dark:border-[#283145] dark:text-red-400 dark:hover:bg-red-950/30"
                            aria-label={`Delete incident ${item.title}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* AUTHORIZED WHATSAPP BUSINESS ACCOUNTS */}
      {section === 'whatsapp' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E3E6EC] bg-white p-4 text-xs leading-relaxed text-[#5C6575] dark:border-[#222938] dark:bg-[#131822] dark:text-[#8E98AA]">
            Connect only <strong>authorized WhatsApp Business Cloud API</strong> accounts you own or administer. VELVORA encrypts System User tokens with AES-256-GCM and runs read-only health checks against <code className="font-mono text-[#0F141E] dark:text-white">graph.facebook.com</code>.
          </div>

          {accountsLoading ? (
            <div className="h-32 rounded-2xl bg-[#E8EBF1]/70 dark:bg-[#131822]" />
          ) : accounts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D3D8E3] bg-white px-6 py-14 text-center dark:border-[#283145] dark:bg-[#131822]">
              <MessageSquare className="mx-auto h-8 w-8 text-[#8E98AA]" />
              <h2 className="mt-3 font-display text-base font-semibold text-[#0F141E] dark:text-white">
                No WhatsApp Business accounts linked
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-[#5C6575] dark:text-[#8E98AA]">
                Add your Phone Number ID and encrypted System User token to monitor verified business name, quality rating, and connection health.
              </p>
              <button
                type="button"
                onClick={() => setWabaEditor({ ...EMPTY_WABA })}
                className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2451F5] px-4 text-xs font-semibold text-white hover:bg-[#1D42CC] dark:bg-[#4C74FF]"
              >
                <Plus className="h-4 w-4" />
                Connect first account
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {accounts.map((acc) => (
                <article
                  key={acc.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-base font-semibold text-[#0F141E] dark:text-white">
                          {acc.label}
                        </h3>
                        <div className="mt-1 font-mono text-xs text-[#5C6575] dark:text-[#8E98AA]">
                          {acc.displayPhoneNumber || `Phone ID: ${acc.phoneNumberId}`}
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-medium text-[#5C6575] dark:text-[#8E98AA]">
                        {acc.apiVersion}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-[#5C6575] dark:text-[#8E98AA]">
                      <div>
                        <div className="text-[11px] text-[#6E7787] dark:text-[#788296]">Verified name</div>
                        <div className="mt-0.5 font-medium text-[#0F141E] dark:text-white">
                          {acc.verifiedName || 'Not checked'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#6E7787] dark:text-[#788296]">Quality rating</div>
                        <div className="mt-0.5 font-medium text-[#0F141E] dark:text-white">
                          {acc.qualityRating}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#6E7787] dark:text-[#788296]">Phone Number ID</div>
                        <div className="mt-0.5 font-mono text-[#0F141E] dark:text-white">{acc.phoneNumberId}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#6E7787] dark:text-[#788296]">Stored token</div>
                        <div className="mt-0.5 font-mono text-[#0F141E] dark:text-white">
                          {acc.hasToken ? acc.tokenPreview : 'Missing'}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                      {acc.status === 'connected' && (
                        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Connected
                        </span>
                      )}
                      {acc.status === 'error' && (
                        <span className="inline-flex items-center gap-1.5 font-medium text-red-600 dark:text-red-400">
                          <XCircle className="h-3.5 w-3.5" />
                          Connection error
                        </span>
                      )}
                      {acc.status === 'unverified' && (
                        <span className="text-[#6E7787] dark:text-[#788296]">Unverified</span>
                      )}
                      {acc.lastCheckedAt && (
                        <span className="tabular-nums text-[#6E7787] dark:text-[#788296]">
                          · {formatRelativeTime(acc.lastCheckedAt)}
                        </span>
                      )}
                    </div>
                    {acc.lastError && (
                      <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">
                        {acc.lastError}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 flex items-center gap-2 border-t border-[#ECEFF4] pt-4 dark:border-[#1F2636]">
                    <button
                      type="button"
                      disabled={checkingId === acc.id}
                      onClick={() => handleCheckWaba(acc)}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E3E6EC] bg-[#F8F9FB] px-3 text-xs font-semibold text-[#0F141E] hover:bg-[#EFF1F5] disabled:opacity-60 dark:border-[#283145] dark:bg-[#19202F] dark:text-white dark:hover:bg-[#222B3F]"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${checkingId === acc.id ? 'animate-spin' : ''}`} />
                      {checkingId === acc.id ? 'Checking...' : 'Check status'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditWaba(acc)}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#E3E6EC] text-[#5C6575] hover:bg-[#EFF1F5] dark:border-[#283145] dark:text-[#8E98AA] dark:hover:bg-[#1F2739]"
                      aria-label={`Edit ${acc.label}`}
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteWaba(acc)}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#E3E6EC] text-red-600 hover:bg-red-50 dark:border-[#283145] dark:text-red-400 dark:hover:bg-red-950/30"
                      aria-label={`Remove ${acc.label}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* EMBEDDED ACTIVITY LOG */}
      {section === 'activity' && <ActivityView embedded onToast={onToast} />}

      {/* OFFICIAL REPORTING CHANNELS */}
      {section === 'channels' && (
        <section className="space-y-4">
          <div className="rounded-2xl border border-[#E3E6EC] bg-white p-5 text-xs leading-relaxed text-[#5C6575] dark:border-[#222938] dark:bg-[#131822] dark:text-[#8E98AA]">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#2451F5] dark:text-[#6F90FF]" />
              <p>
                Only official WhatsApp and Meta channels can investigate abuse or take enforcement action on an account. Document incidents in the <strong>Incidents</strong> tab first, then submit reports directly through the official links below.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {OFFICIAL_CHANNELS.map((ch) => (
              <a
                key={ch.url}
                href={ch.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col justify-between rounded-2xl border border-[#E3E6EC] bg-white p-5 transition-colors hover:border-[#2451F5]/50 dark:border-[#222938] dark:bg-[#131822] dark:hover:border-[#4C74FF]/50"
              >
                <div>
                  <div className="text-[11px] font-medium text-[#2451F5] dark:text-[#7899FF]">
                    {ch.org}
                  </div>
                  <h3 className="mt-1 font-display text-base font-semibold text-[#0F141E] dark:text-white">
                    {ch.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#5C6575] dark:text-[#8E98AA]">
                    {ch.description}
                  </p>
                </div>
                <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F141E] group-hover:text-[#2451F5] dark:text-[#C5CCD9] dark:group-hover:text-[#7899FF]">
                  Open official page
                  <ExternalLink className="h-3.5 w-3.5" />
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* NEW INCIDENT MODAL */}
      {newIncident && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setNewIncident(null)}
        >
          <form
            onSubmit={handleCreateIncident}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#E3E6EC] bg-white p-6 shadow-2xl dark:border-[#222938] dark:bg-[#131822] sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-semibold text-[#0F141E] dark:text-white">
                Document security incident
              </h2>
              <button
                type="button"
                onClick={() => setNewIncident(null)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#5C6575] hover:bg-[#EFF1F5] dark:text-[#8E98AA] dark:hover:bg-[#1C2333]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                  Incident title
                </label>
                <input
                  type="text"
                  required
                  value={newIncident.title}
                  onChange={(e) => setNewIncident({ ...newIncident, title: e.target.value })}
                  placeholder="Suspicious impersonation message reported by customer"
                  className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                    Category
                  </label>
                  <select
                    value={newIncident.category}
                    onChange={(e) =>
                      setNewIncident({ ...newIncident, category: e.target.value as IncidentCategory })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                  >
                    <option value="phishing">Phishing</option>
                    <option value="impersonation">Impersonation</option>
                    <option value="unauthorized_access">Unauthorized access</option>
                    <option value="spam_abuse">Spam / Abuse</option>
                    <option value="suspicious_api">Suspicious API</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                    Severity
                  </label>
                  <select
                    value={newIncident.severity}
                    onChange={(e) =>
                      setNewIncident({ ...newIncident, severity: e.target.value as IncidentSeverity })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>
              {accounts.length > 0 && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                    Affected WhatsApp account (optional)
                  </label>
                  <select
                    value={newIncident.whatsappAccountId}
                    onChange={(e) =>
                      setNewIncident({ ...newIncident, whatsappAccountId: e.target.value })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                  >
                    <option value="">None</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label} ({a.displayPhoneNumber || a.phoneNumberId})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                  Reference contact or handle (optional)
                </label>
                <input
                  type="text"
                  value={newIncident.referenceContact}
                  onChange={(e) =>
                    setNewIncident({ ...newIncident, referenceContact: e.target.value })
                  }
                  placeholder="+1 555 0199 or ticket reference"
                  className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                  Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={newIncident.description}
                  onChange={(e) => setNewIncident({ ...newIncident, description: e.target.value })}
                  placeholder="Summarize timestamps, observed messages, or suspicious events."
                  className="w-full rounded-xl border border-[#D8DCE5] bg-white p-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                  Evidence reference (optional)
                </label>
                <input
                  type="text"
                  value={newIncident.evidenceRef}
                  onChange={(e) => setNewIncident({ ...newIncident, evidenceRef: e.target.value })}
                  placeholder="Case ID, screenshot filename, or Meta ticket #"
                  className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                />
              </div>
            </div>
            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setNewIncident(null)}
                className="min-h-[44px] flex-1 rounded-xl border border-[#D8DCE5] text-xs font-semibold text-[#394253] dark:border-[#283145] dark:text-[#C5CCD9]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingIncident}
                className="min-h-[44px] flex-1 rounded-xl bg-[#2451F5] text-xs font-semibold text-white hover:bg-[#1D42CC] disabled:opacity-60 dark:bg-[#4C74FF]"
              >
                {savingIncident ? 'Saving...' : 'Save incident'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MANUAL REVIEW DRAWER / MODAL */}
      {reviewing && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setReviewing(null)}
        >
          <form
            onSubmit={handleSaveReview}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#E3E6EC] bg-white p-6 shadow-2xl dark:border-[#222938] dark:bg-[#131822] sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-semibold text-[#0F141E] dark:text-white">
                Manual review
              </h2>
              <button
                type="button"
                onClick={() => setReviewing(null)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#5C6575] hover:bg-[#EFF1F5] dark:text-[#8E98AA] dark:hover:bg-[#1C2333]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-[#5C6575] dark:text-[#8E98AA]">{reviewing.title}</p>
            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                    Status
                  </label>
                  <select
                    value={reviewStatus}
                    onChange={(e) => setReviewStatus(e.target.value as IncidentStatus)}
                    className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3 text-sm text-[#0F141E] dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                  >
                    <option value="open">Open</option>
                    <option value="under_review">Under review</option>
                    <option value="resolved">Resolved</option>
                    <option value="dismissed">Dismissed</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                    Severity
                  </label>
                  <select
                    value={reviewSeverity}
                    onChange={(e) => setReviewSeverity(e.target.value as IncidentSeverity)}
                    className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3 text-sm text-[#0F141E] dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                  Reviewer notes &amp; resolution steps
                </label>
                <textarea
                  rows={4}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Document findings, official WhatsApp ticket number, and actions taken."
                  className="w-full rounded-xl border border-[#D8DCE5] bg-white p-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                />
              </div>
            </div>
            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setReviewing(null)}
                className="min-h-[44px] flex-1 rounded-xl border border-[#D8DCE5] text-xs font-semibold text-[#394253] dark:border-[#283145] dark:text-[#C5CCD9]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingReview}
                className="min-h-[44px] flex-1 rounded-xl bg-[#2451F5] text-xs font-semibold text-white hover:bg-[#1D42CC] disabled:opacity-60 dark:bg-[#4C74FF]"
              >
                {savingReview ? 'Saving...' : 'Update review'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* WHATSAPP ACCOUNT MODAL */}
      {wabaEditor && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setWabaEditor(null)}
        >
          <form
            onSubmit={handleSaveWaba}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#E3E6EC] bg-white p-6 shadow-2xl dark:border-[#222938] dark:bg-[#131822] sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-semibold text-[#0F141E] dark:text-white">
                {wabaEditor.id ? 'Edit WhatsApp account' : 'Connect WhatsApp Business'}
              </h2>
              <button
                type="button"
                onClick={() => setWabaEditor(null)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#5C6575] hover:bg-[#EFF1F5] dark:text-[#8E98AA] dark:hover:bg-[#1C2333]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                  Account label
                </label>
                <input
                  type="text"
                  required
                  value={wabaEditor.label}
                  onChange={(e) => setWabaEditor({ ...wabaEditor, label: e.target.value })}
                  placeholder="Primary Support Line"
                  className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                    Phone Number ID
                  </label>
                  <input
                    type="text"
                    required
                    value={wabaEditor.phoneNumberId}
                    onChange={(e) => setWabaEditor({ ...wabaEditor, phoneNumberId: e.target.value })}
                    placeholder="123456789012345"
                    className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3 font-mono text-xs text-[#0F141E] dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                    Graph API version
                  </label>
                  <input
                    type="text"
                    required
                    value={wabaEditor.apiVersion}
                    onChange={(e) => setWabaEditor({ ...wabaEditor, apiVersion: e.target.value })}
                    placeholder="v21.0"
                    className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3 font-mono text-xs text-[#0F141E] dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                    WABA ID (optional)
                  </label>
                  <input
                    type="text"
                    value={wabaEditor.wabaId}
                    onChange={(e) => setWabaEditor({ ...wabaEditor, wabaId: e.target.value })}
                    placeholder="Business account ID"
                    className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3 font-mono text-xs text-[#0F141E] dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                    Display number (optional)
                  </label>
                  <input
                    type="text"
                    value={wabaEditor.displayPhoneNumber}
                    onChange={(e) =>
                      setWabaEditor({ ...wabaEditor, displayPhoneNumber: e.target.value })
                    }
                    placeholder="+1 555 0100"
                    className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3 text-sm text-[#0F141E] dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                  />
                </div>
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                    System User Access Token
                  </label>
                  {wabaEditor.id && wabaEditor.keepExistingToken && (
                    <button
                      type="button"
                      onClick={() => setWabaEditor({ ...wabaEditor, keepExistingToken: false })}
                      className="text-xs font-medium text-[#2451F5] hover:underline dark:text-[#6F90FF]"
                    >
                      Replace stored token
                    </button>
                  )}
                </div>
                {wabaEditor.id && wabaEditor.keepExistingToken ? (
                  <div className="rounded-xl border border-[#E3E6EC] bg-[#F8F9FB] px-3.5 py-3 text-xs text-[#5C6575] dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-[#8E98AA]">
                    Existing encrypted token preserved on server.
                  </div>
                ) : (
                  <input
                    type="password"
                    value={wabaEditor.accessToken}
                    onChange={(e) => setWabaEditor({ ...wabaEditor, accessToken: e.target.value })}
                    placeholder="Encrypted with AES-256-GCM"
                    className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 font-mono text-xs text-[#0F141E] dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                  />
                )}
              </div>
            </div>
            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setWabaEditor(null)}
                className="min-h-[44px] flex-1 rounded-xl border border-[#D8DCE5] text-xs font-semibold text-[#394253] dark:border-[#283145] dark:text-[#C5CCD9]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingWaba}
                className="min-h-[44px] flex-1 rounded-xl bg-[#2451F5] text-xs font-semibold text-white hover:bg-[#1D42CC] disabled:opacity-60 dark:bg-[#4C74FF]"
              >
                {savingWaba ? 'Saving...' : wabaEditor.id ? 'Save changes' : 'Save integration'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
