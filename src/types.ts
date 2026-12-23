export type ThemeMode = 'dark' | 'light' | 'system';

export type NavTab = 'home' | 'apis' | 'alerts' | 'activity' | 'account';

export interface ProviderCapabilities {
  totpSupported: boolean;
  emailProviderConfigured: boolean;
  smsProviderConfigured: boolean;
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
  baseUrl: string;
  authType: 'none' | 'bearer' | 'header';
  headerName: string;
  hasKey: boolean;
  keyPreview: string;
  enabled: boolean;
  lastStatus: 'untested' | 'reachable' | 'error';
  lastHttpCode: number | null;
  lastLatencyMs: number | null;
  lastCheckedAt: string | null;
  createdAt: string;
  updatedAt: string;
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
    unreadNotifications: number;
    totalActivity: number;
    twoFactorActive: boolean;
  };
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
