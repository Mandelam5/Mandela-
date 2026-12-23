export type ThemeMode = 'dark' | 'light' | 'system';

export type NavTab = 'home' | 'security' | 'apis' | 'alerts' | 'account';

export type SecuritySection = 'incidents' | 'whatsapp' | 'activity' | 'channels';

export interface ProviderCapabilities {
  totpSupported: boolean;
  emailProviderConfigured: boolean;
  smsProviderConfigured: boolean;
  telegramProviderConfigured: boolean;
  persistentEncryptionKey: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  title: string;
  phone: string;
  bio: string;
  timezone: string;
  avatarColor: string;
  themePreference: ThemeMode;
  emailAlerts: boolean;
  securityAlerts: boolean;
  apiAlerts: boolean;
  pushDigest: boolean;
  totpEnabled: boolean;
  telegramChatId: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionItem {
  id: string;
  deviceLabel: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface ApiEndpoint {
  id: string;
  name: string;
  category: 'general' | 'whatsapp' | 'webhook' | 'gateway';
  baseUrl: string;
  authType: 'none' | 'bearer' | 'header';
  headerName: string;
  hasKey: boolean;
  keyPreview: string;
  enabled: boolean;
  lastStatus: 'untested' | 'reachable' | 'error';
  lastHttpCode: number | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  lastCheckedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppAccount {
  id: string;
  label: string;
  displayPhoneNumber: string;
  phoneNumberId: string;
  wabaId: string;
  verifiedName: string;
  apiVersion: string;
  hasToken: boolean;
  tokenPreview: string;
  status: 'unverified' | 'connected' | 'error';
  qualityRating: string;
  lastError: string | null;
  lastCheckedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type IncidentCategory =
  | 'phishing'
  | 'impersonation'
  | 'unauthorized_access'
  | 'spam_abuse'
  | 'suspicious_api'
  | 'other';

export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';

export type IncidentStatus = 'open' | 'under_review' | 'resolved' | 'dismissed';

export interface SecurityIncident {
  id: string;
  title: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  referenceContact: string;
  description: string;
  reviewNotes: string;
  evidenceRef: string;
  whatsappAccountId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SecurityFinding {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  actionTab: NavTab;
  actionSection?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: 'security' | 'system' | 'api' | 'account';
  read: boolean;
  createdAt: string;
}

export interface ActivityItem {
  id: string;
  action: string;
  category: 'auth' | 'profile' | 'security' | 'api' | 'notification' | 'settings';
  detail: string;
  deviceLabel: string;
  createdAt: string;
}

export interface DashboardData {
  stats: {
    activeSessions: number;
    configuredApis: number;
    reachableApis: number;
    errorApis: number;
    unreadNotifications: number;
    totalActivity: number;
    twoFactorActive: boolean;
    whatsappTotal: number;
    whatsappConnected: number;
    whatsappErrors: number;
    openIncidents: number;
    highCriticalIncidents: number;
  };
  securityFindings: SecurityFinding[];
  activitySeries: { dateKey: string; label: string; events: number }[];
  recentActivity: ActivityItem[];
  recentNotifications: NotificationItem[];
  providers: ProviderCapabilities;
}

export interface ToastNotice {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
}
