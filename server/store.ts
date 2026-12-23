import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  displayName: string;
  title: string;
  phone: string;
  bio: string;
  timezone: string;
  avatarColor: string;
  themePreference: 'dark' | 'light' | 'system';
  emailAlerts: boolean;
  securityAlerts: boolean;
  apiAlerts: boolean;
  pushDigest: boolean;
  totpEnabled: boolean;
  totpEncryptedSecret: string | null;
  totpPendingEncryptedSecret: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  deviceLabel: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
}

export interface ApiConfigRecord {
  id: string;
  userId: string;
  name: string;
  baseUrl: string;
  authType: 'none' | 'bearer' | 'header';
  headerName: string;
  keyEncrypted: string;
  keyPreview: string;
  enabled: boolean;
  lastStatus: 'untested' | 'reachable' | 'error';
  lastHttpCode: number | null;
  lastLatencyMs: number | null;
  lastCheckedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  title: string;
  message: string;
  category: 'security' | 'system' | 'api' | 'account';
  read: boolean;
  createdAt: string;
}

export interface ActivityRecord {
  id: string;
  userId: string;
  action: string;
  category: 'auth' | 'profile' | 'security' | 'api' | 'notification' | 'settings';
  detail: string;
  deviceLabel: string;
  createdAt: string;
}

export interface VelvoraStoreData {
  users: UserRecord[];
  sessions: SessionRecord[];
  apiConfigs: ApiConfigRecord[];
  notifications: NotificationRecord[];
  activityLog: ActivityRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'velvora-store.json');

const EMPTY_STORE: VelvoraStoreData = {
  users: [],
  sessions: [],
  apiConfigs: [],
  notifications: [],
  activityLog: [],
};

let cache: VelvoraStoreData | null = null;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

export function loadStore(): VelvoraStoreData {
  if (cache) return cache;
  ensureDir();
  if (!fs.existsSync(STORE_PATH)) {
    cache = structuredClone(EMPTY_STORE);
    return cache;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<VelvoraStoreData>;
    cache = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      apiConfigs: Array.isArray(parsed.apiConfigs) ? parsed.apiConfigs : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      activityLog: Array.isArray(parsed.activityLog) ? parsed.activityLog : [],
    };
  } catch {
    cache = structuredClone(EMPTY_STORE);
  }
  return cache;
}

export function saveStore(data: VelvoraStoreData): void {
  cache = data;
  ensureDir();
  const tmpPath = `${STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmpPath, STORE_PATH);
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(10).toString('hex')}`;
}

export function sanitizeUser(user: UserRecord) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    title: user.title,
    phone: user.phone,
    bio: user.bio,
    timezone: user.timezone,
    avatarColor: user.avatarColor,
    themePreference: user.themePreference,
    emailAlerts: user.emailAlerts,
    securityAlerts: user.securityAlerts,
    apiAlerts: user.apiAlerts,
    pushDigest: user.pushDigest,
    totpEnabled: user.totpEnabled,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function sanitizeApiConfig(api: ApiConfigRecord) {
  return {
    id: api.id,
    name: api.name,
    baseUrl: api.baseUrl,
    authType: api.authType,
    headerName: api.headerName,
    hasKey: Boolean(api.keyEncrypted),
    keyPreview: api.keyPreview,
    enabled: api.enabled,
    lastStatus: api.lastStatus,
    lastHttpCode: api.lastHttpCode,
    lastLatencyMs: api.lastLatencyMs,
    lastCheckedAt: api.lastCheckedAt,
    createdAt: api.createdAt,
    updatedAt: api.updatedAt,
  };
}

export function getProviderCapabilities() {
  const emailConfigured = Boolean(process.env.RESEND_API_KEY?.trim() && process.env.OTP_EMAIL_FROM?.trim());
  const smsConfigured = Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_VERIFY_SERVICE_SID?.trim()
  );
  const persistentEncryptionKey = Boolean(
    process.env.VELVORA_ENCRYPTION_KEY?.trim() && process.env.VELVORA_ENCRYPTION_KEY.trim().length >= 16
  );
  return {
    totpSupported: true,
    emailProviderConfigured: emailConfigured,
    smsProviderConfigured: smsConfigured,
    persistentEncryptionKey,
  };
}

export function logActivity(
  store: VelvoraStoreData,
  userId: string,
  action: string,
  category: ActivityRecord['category'],
  detail: string,
  deviceLabel: string
) {
  store.activityLog.unshift({
    id: newId('act'),
    userId,
    action,
    category,
    detail,
    deviceLabel,
    createdAt: new Date().toISOString(),
  });
  // Cap per-user log retention to 500 entries to keep storage compact
  let count = 0;
  store.activityLog = store.activityLog.filter((item) => {
    if (item.userId !== userId) return true;
    count += 1;
    return count <= 500;
  });
}

export function pushNotification(
  store: VelvoraStoreData,
  userId: string,
  title: string,
  message: string,
  category: NotificationRecord['category']
) {
  store.notifications.unshift({
    id: newId('ntf'),
    userId,
    title,
    message,
    category,
    read: false,
    createdAt: new Date().toISOString(),
  });
  let count = 0;
  store.notifications = store.notifications.filter((item) => {
    if (item.userId !== userId) return true;
    count += 1;
    return count <= 200;
  });
}

export function parseDeviceLabel(userAgent: string | undefined): string {
  if (!userAgent) return 'Unknown device';
  const ua = userAgent.toLowerCase();
  let os = 'Browser';
  if (ua.includes('android')) os = 'Android';
  else if (ua.includes('iphone') || ua.includes('ipad')) os = 'iOS';
  else if (ua.includes('mac os')) os = 'macOS';
  else if (ua.includes('windows')) os = 'Windows';
  else if (ua.includes('linux')) os = 'Linux';

  let browser = 'Web';
  if (ua.includes('edg/')) browser = 'Edge';
  else if (ua.includes('chrome/')) browser = 'Chrome';
  else if (ua.includes('firefox/')) browser = 'Firefox';
  else if (ua.includes('safari/')) browser = 'Safari';

  return `${os} · ${browser}`;
}
