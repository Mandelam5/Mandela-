import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  buildOtpauthUri,
  decryptSecret,
  encryptSecret,
  generateBase32Secret,
  generateSessionToken,
  hashPassword,
  maskSecret,
  sha256Hex,
  validateSafeExternalUrl,
  validateUrlSyntaxOnly,
  verifyPassword,
  verifyTotpCode,
} from './server/crypto.ts';
import {
  getProviderCapabilities,
  loadStore,
  logActivity,
  newId,
  parseDeviceLabel,
  pushNotification,
  sanitizeApiConfig,
  sanitizeUser,
  sanitizeWhatsAppAccount,
  saveStore,
} from './server/store.ts';
import type {
  SecurityIncidentRecord,
  SessionRecord,
  UserRecord,
  WhatsAppAccountRecord,
} from './server/store.ts';
import {
  generateNumericOtp,
  hashOtpCode,
  sendEmailOtp,
  sendTelegramOtp,
  verifyOtpHash,
} from './server/otp.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface AuthedRequest extends Request {
  user?: UserRecord;
  session?: SessionRecord;
}

// In-memory rate limiter for auth routes
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) return false;
  bucket.count += 1;
  return true;
}

function getClientKey(req: Request, suffix = ''): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return `${ip}:${suffix}`;
}

function pruneExpiredSessions() {
  const store = loadStore();
  const now = Date.now();
  const beforeSessions = store.sessions.length;
  const beforeChallenges = store.otpChallenges.length;
  store.sessions = store.sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
  store.otpChallenges = store.otpChallenges.filter((c) => new Date(c.expiresAt).getTime() > now);
  if (store.sessions.length !== beforeSessions || store.otpChallenges.length !== beforeChallenges) {
    saveStore(store);
  }
}

function createSession(userId: string, deviceLabel: string): { token: string; session: SessionRecord } {
  const store = loadStore();
  const token = generateSessionToken();
  const now = new Date();
  const session: SessionRecord = {
    id: newId('ses'),
    userId,
    tokenHash: sha256Hex(token),
    deviceLabel,
    createdAt: now.toISOString(),
    lastActiveAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS).toISOString(),
  };
  store.sessions.push(session);
  saveStore(store);
  return { token, session };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const tokenHash = sha256Hex(token);
  const store = loadStore();
  const session = store.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session || new Date(session.expiresAt).getTime() <= Date.now()) {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return;
  }
  const user = store.users.find((u) => u.id === session.userId);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  // Update lastActiveAt at most once per minute to avoid excess writes
  if (Date.now() - new Date(session.lastActiveAt).getTime() > 60_000) {
    session.lastActiveAt = new Date().toISOString();
    saveStore(store);
  }
  req.user = user;
  req.session = session;
  next();
}

const registerSchema = z.object({
  displayName: z.string().trim().min(2, 'Enter your full name.').max(60),
  email: z.string().trim().email('Enter a valid email address.').max(120),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128)
    .regex(/[A-Za-z]/, 'Password must include a letter.')
    .regex(/[0-9]/, 'Password must include a number.'),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(120),
  password: z.string().min(1, 'Enter your password.').max(128),
  totpCode: z.string().trim().optional(),
});

const recoverSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(120),
  totpCode: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit authenticator code.'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .max(128)
    .regex(/[A-Za-z]/, 'New password must include a letter.')
    .regex(/[0-9]/, 'New password must include a number.'),
});

const profileSchema = z.object({
  displayName: z.string().trim().min(2).max(60).optional(),
  title: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(30).optional(),
  bio: z.string().trim().max(280).optional(),
  timezone: z.string().trim().max(64).optional(),
  avatarColor: z
    .enum(['#2451F5', '#0F766E', '#1E293B', '#4338CA', '#0369A1', '#334155'])
    .optional(),
});

const settingsSchema = z.object({
  themePreference: z.enum(['dark', 'light', 'system']).optional(),
  emailAlerts: z.boolean().optional(),
  securityAlerts: z.boolean().optional(),
  apiAlerts: z.boolean().optional(),
  pushDigest: z.boolean().optional(),
});

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .max(128)
    .regex(/[A-Za-z]/, 'New password must include a letter.')
    .regex(/[0-9]/, 'New password must include a number.'),
  revokeOtherSessions: z.boolean().optional(),
});

const apiConfigCreateSchema = z.object({
  name: z.string().trim().min(2, 'Enter an endpoint name.').max(60),
  category: z.enum(['general', 'whatsapp', 'webhook', 'gateway']).optional().default('general'),
  baseUrl: z.string().trim().min(8).max(300),
  authType: z.enum(['none', 'bearer', 'header']),
  headerName: z.string().trim().max(60).optional().default('X-API-Key'),
  apiKey: z.string().trim().max(512).optional().default(''),
  enabled: z.boolean().optional().default(true),
});

const apiConfigUpdateSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  category: z.enum(['general', 'whatsapp', 'webhook', 'gateway']).optional(),
  baseUrl: z.string().trim().min(8).max(300).optional(),
  authType: z.enum(['none', 'bearer', 'header']).optional(),
  headerName: z.string().trim().max(60).optional(),
  apiKey: z.string().trim().max(512).optional(),
  keepExistingKey: z.boolean().optional(),
  enabled: z.boolean().optional(),
});

const whatsappAccountCreateSchema = z.object({
  label: z.string().trim().min(2, 'Enter an integration label.').max(60),
  displayPhoneNumber: z.string().trim().max(32).optional().default(''),
  phoneNumberId: z
    .string()
    .trim()
    .regex(/^\d{5,30}$/, 'Phone Number ID must contain 5–30 digits.'),
  wabaId: z
    .string()
    .trim()
    .regex(/^\d{5,30}$/, 'WhatsApp Business Account ID must contain 5–30 digits.')
    .or(z.literal(''))
    .optional()
    .default(''),
  apiVersion: z
    .string()
    .trim()
    .regex(/^v\d{2}\.\d$/, 'API version should look like v21.0.')
    .optional()
    .default('v21.0'),
  accessToken: z.string().trim().max(1024).optional().default(''),
});

const whatsappAccountUpdateSchema = z.object({
  label: z.string().trim().min(2).max(60).optional(),
  displayPhoneNumber: z.string().trim().max(32).optional(),
  phoneNumberId: z
    .string()
    .trim()
    .regex(/^\d{5,30}$/, 'Phone Number ID must contain 5–30 digits.')
    .optional(),
  wabaId: z
    .string()
    .trim()
    .regex(/^\d{5,30}$/, 'WhatsApp Business Account ID must contain 5–30 digits.')
    .or(z.literal(''))
    .optional(),
  apiVersion: z
    .string()
    .trim()
    .regex(/^v\d{2}\.\d$/, 'API version should look like v21.0.')
    .optional(),
  accessToken: z.string().trim().max(1024).optional(),
  keepExistingToken: z.boolean().optional(),
});

const incidentCreateSchema = z.object({
  title: z.string().trim().min(3, 'Provide a concise incident title.').max(100),
  category: z.enum([
    'phishing',
    'impersonation',
    'unauthorized_access',
    'spam_abuse',
    'suspicious_api',
    'other',
  ]),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  referenceContact: z.string().trim().max(80).optional().default(''),
  description: z.string().trim().min(5, 'Describe what occurred.').max(1200),
  evidenceRef: z.string().trim().max(240).optional().default(''),
  whatsappAccountId: z.string().trim().max(64).nullable().optional(),
});

const incidentUpdateSchema = z.object({
  status: z.enum(['open', 'under_review', 'resolved', 'dismissed']).optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  reviewNotes: z.string().trim().max(1200).optional(),
});

const otpRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid account email.').max(120),
  channel: z.enum(['email', 'telegram']),
  purpose: z.enum(['recover']).default('recover'),
});

const otpRecoverSchema = z.object({
  email: z.string().trim().email('Enter a valid account email.').max(120),
  channel: z.enum(['email', 'telegram']),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code.'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .max(128)
    .regex(/[A-Za-z]/, 'New password must include a letter.')
    .regex(/[0-9]/, 'New password must include a number.'),
});

const securityChannelsSchema = z.object({
  telegramChatId: z
    .string()
    .trim()
    .regex(/^-?\d{5,20}$/, 'Enter a numeric Telegram Chat ID (5–20 digits).')
    .or(z.literal('')),
});

const notificationCreateSchema = z.object({
  title: z.string().trim().min(2).max(80),
  message: z.string().trim().min(2).max(280),
  category: z.enum(['security', 'system', 'api', 'account']).default('system'),
});

const AVATAR_COLORS = ['#2451F5', '#0F766E', '#1E293B', '#4338CA', '#0369A1', '#334155'];

async function startServer() {
  pruneExpiredSessions();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      app: 'VELVORA',
      providers: getProviderCapabilities(),
    });
  });

  // --- Authentication ---
  app.post('/api/auth/register', (req, res) => {
    if (!checkRateLimit(getClientKey(req, 'register'), 15, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many registration attempts. Try again shortly.' });
      return;
    }
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const store = loadStore();
    if (store.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const now = new Date().toISOString();
    const deviceLabel = parseDeviceLabel(req.headers['user-agent']);
    const user: UserRecord = {
      id: newId('usr'),
      email,
      passwordHash: hashPassword(parsed.data.password),
      displayName: parsed.data.displayName,
      title: 'Workspace Owner',
      phone: '',
      bio: '',
      timezone: 'UTC',
      avatarColor: AVATAR_COLORS[store.users.length % AVATAR_COLORS.length],
      themePreference: 'dark',
      emailAlerts: true,
      securityAlerts: true,
      apiAlerts: true,
      pushDigest: false,
      totpEnabled: false,
      totpEncryptedSecret: null,
      totpPendingEncryptedSecret: null,
      telegramChatId: '',
      createdAt: now,
      updatedAt: now,
    };
    store.users.push(user);
    logActivity(store, user.id, 'Account created', 'auth', `Registered ${email}`, deviceLabel);
    pushNotification(
      store,
      user.id,
      'Welcome to VELVORA',
      'Your workspace is ready. Enable two-factor authentication in Account Settings for stronger protection.',
      'security'
    );
    saveStore(store);

    const { token, session } = createSession(user.id, deviceLabel);
    res.status(201).json({
      token,
      sessionId: session.id,
      user: sanitizeUser(user),
      providers: getProviderCapabilities(),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    if (!checkRateLimit(getClientKey(req, 'login'), 25, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Wait a few minutes and try again.' });
      return;
    }
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const store = loadStore();
    const user = store.users.find((u) => u.email === email);
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const deviceLabel = parseDeviceLabel(req.headers['user-agent']);

    if (user.totpEnabled && user.totpEncryptedSecret) {
      if (!parsed.data.totpCode) {
        res.json({ requiresTotp: true });
        return;
      }
      const secret = decryptSecret(user.totpEncryptedSecret);
      if (!secret || !verifyTotpCode(secret, parsed.data.totpCode)) {
        logActivity(store, user.id, 'Failed 2FA verification', 'security', 'Incorrect authenticator code during sign-in', deviceLabel);
        saveStore(store);
        res.status(401).json({ error: 'Invalid 6-digit authenticator code.', requiresTotp: true });
        return;
      }
    }

    logActivity(store, user.id, 'Signed in', 'auth', user.totpEnabled ? 'Verified with password and authenticator app' : 'Verified with password', deviceLabel);
    saveStore(store);

    const { token, session } = createSession(user.id, deviceLabel);
    res.json({
      token,
      sessionId: session.id,
      user: sanitizeUser(user),
      providers: getProviderCapabilities(),
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    store.sessions = store.sessions.filter((s) => s.id !== req.session!.id);
    logActivity(store, req.user!.id, 'Signed out', 'auth', 'Current session ended', req.session!.deviceLabel);
    saveStore(store);
    res.json({ ok: true });
  });

  app.post('/api/auth/recover', (req, res) => {
    if (!checkRateLimit(getClientKey(req, 'recover'), 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many recovery attempts. Please wait before trying again.' });
      return;
    }
    const parsed = recoverSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid recovery details.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const store = loadStore();
    const user = store.users.find((u) => u.email === email);
    if (!user || !user.totpEnabled || !user.totpEncryptedSecret) {
      res.status(400).json({
        error: 'Recovery requires an account with an enrolled authenticator app. If you have not enabled 2FA, configure an authorized email provider (RESEND_API_KEY) on the server.',
      });
      return;
    }
    const secret = decryptSecret(user.totpEncryptedSecret);
    if (!secret || !verifyTotpCode(secret, parsed.data.totpCode)) {
      res.status(401).json({ error: 'Invalid 6-digit authenticator code.' });
      return;
    }
    user.passwordHash = hashPassword(parsed.data.newPassword);
    user.updatedAt = new Date().toISOString();
    // Revoke all existing sessions on recovery
    store.sessions = store.sessions.filter((s) => s.userId !== user.id);
    const deviceLabel = parseDeviceLabel(req.headers['user-agent']);
    logActivity(store, user.id, 'Password recovered', 'security', 'Password reset via authenticator verification; all sessions revoked', deviceLabel);
    pushNotification(
      store,
      user.id,
      'Password reset completed',
      'Your password was updated using your authenticator app and previous sessions were signed out.',
      'security'
    );
    saveStore(store);
    res.json({ ok: true, message: 'Password updated. Sign in with your new password.' });
  });

  // --- Email / Telegram OTP Challenge (Authorized Server Providers Only) ---
  app.post('/api/auth/otp/request', async (req, res) => {
    if (!checkRateLimit(getClientKey(req, 'otp_req'), 6, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many code requests. Please wait a few minutes.' });
      return;
    }
    const parsed = otpRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid OTP request.' });
      return;
    }
    const caps = getProviderCapabilities();
    if (parsed.data.channel === 'email' && !caps.emailProviderConfigured) {
      res.status(503).json({
        error: 'Email OTP delivery is not configured on this server. Set RESEND_API_KEY and OTP_EMAIL_FROM.',
      });
      return;
    }
    if (parsed.data.channel === 'telegram' && !caps.telegramProviderConfigured) {
      res.status(503).json({
        error: 'Telegram OTP delivery is not configured on this server. Set TELEGRAM_BOT_TOKEN.',
      });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const store = loadStore();
    const user = store.users.find((u) => u.email === email);
    if (!user) {
      // Uniform response to avoid account enumeration
      res.json({ ok: true, message: 'If an eligible account matches, a 6-digit code has been sent.' });
      return;
    }
    if (parsed.data.channel === 'telegram' && !user.telegramChatId) {
      res.json({ ok: true, message: 'If an eligible account matches, a 6-digit code has been sent.' });
      return;
    }

    const challengeId = newId('otp');
    const code = generateNumericOtp();
    const now = new Date();
    const delivery =
      parsed.data.channel === 'email'
        ? await sendEmailOtp(user.email, code, 'Password recovery')
        : await sendTelegramOtp(user.telegramChatId, code, 'Password recovery');

    if (!delivery.ok) {
      res.status(502).json({ error: delivery.error || 'Could not send verification code.' });
      return;
    }

    // Replace any existing recovery challenge for the same user & channel
    store.otpChallenges = store.otpChallenges.filter(
      (c) => !(c.userId === user.id && c.channel === parsed.data.channel && c.purpose === 'recover')
    );
    store.otpChallenges.push({
      id: challengeId,
      userId: user.id,
      channel: parsed.data.channel,
      purpose: 'recover',
      codeHash: hashOtpCode(challengeId, code),
      attempts: 0,
      expiresAt: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
      createdAt: now.toISOString(),
    });
    logActivity(
      store,
      user.id,
      'OTP code requested',
      'security',
      `Sent password recovery code via ${parsed.data.channel}`,
      parseDeviceLabel(req.headers['user-agent'])
    );
    saveStore(store);
    res.json({ ok: true, message: 'If an eligible account matches, a 6-digit code has been sent.' });
  });

  app.post('/api/auth/otp/verify-recover', (req, res) => {
    if (!checkRateLimit(getClientKey(req, 'otp_verify'), 12, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many verification attempts. Please wait before trying again.' });
      return;
    }
    const parsed = otpRecoverSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid verification request.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const store = loadStore();
    const user = store.users.find((u) => u.email === email);
    if (!user) {
      res.status(401).json({ error: 'Invalid or expired verification code.' });
      return;
    }
    const challenge = store.otpChallenges.find(
      (c) =>
        c.userId === user.id &&
        c.channel === parsed.data.channel &&
        c.purpose === 'recover' &&
        new Date(c.expiresAt).getTime() > Date.now()
    );
    if (!challenge) {
      res.status(401).json({ error: 'Code expired or not requested. Request a new code.' });
      return;
    }
    if (challenge.attempts >= 5) {
      store.otpChallenges = store.otpChallenges.filter((c) => c.id !== challenge.id);
      saveStore(store);
      res.status(429).json({ error: 'Too many incorrect attempts. Request a new code.' });
      return;
    }
    if (!verifyOtpHash(challenge.id, parsed.data.code, challenge.codeHash)) {
      challenge.attempts += 1;
      saveStore(store);
      res.status(401).json({ error: 'Invalid 6-digit verification code.' });
      return;
    }
    // Consume challenge, update password, revoke all sessions
    store.otpChallenges = store.otpChallenges.filter((c) => c.id !== challenge.id);
    user.passwordHash = hashPassword(parsed.data.newPassword);
    user.updatedAt = new Date().toISOString();
    store.sessions = store.sessions.filter((s) => s.userId !== user.id);
    const deviceLabel = parseDeviceLabel(req.headers['user-agent']);
    logActivity(
      store,
      user.id,
      'Password recovered',
      'security',
      `Password reset via ${parsed.data.channel} OTP; all sessions revoked`,
      deviceLabel
    );
    pushNotification(
      store,
      user.id,
      'Password reset completed',
      `Your password was updated using ${parsed.data.channel} OTP verification and previous sessions were signed out.`,
      'security'
    );
    saveStore(store);
    res.json({ ok: true, message: 'Password updated. Sign in with your new password.' });
  });

  // --- Profile & Settings ---
  app.get('/api/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({
      user: sanitizeUser(req.user!),
      sessionId: req.session!.id,
      providers: getProviderCapabilities(),
    });
  });

  app.patch('/api/me/profile', requireAuth, (req: AuthedRequest, res) => {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile fields.' });
      return;
    }
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.user!.id)!;
    Object.assign(user, parsed.data);
    user.updatedAt = new Date().toISOString();
    logActivity(store, user.id, 'Profile updated', 'profile', 'Updated account identity details', req.session!.deviceLabel);
    saveStore(store);
    res.json({ user: sanitizeUser(user) });
  });

  app.patch('/api/me/settings', requireAuth, (req: AuthedRequest, res) => {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings.' });
      return;
    }
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.user!.id)!;
    Object.assign(user, parsed.data);
    user.updatedAt = new Date().toISOString();
    logActivity(store, user.id, 'Settings saved', 'settings', 'Updated appearance or alert preferences', req.session!.deviceLabel);
    saveStore(store);
    res.json({ user: sanitizeUser(user) });
  });

  app.patch('/api/me/security-channels', requireAuth, (req: AuthedRequest, res) => {
    const parsed = securityChannelsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid Telegram Chat ID.' });
      return;
    }
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.user!.id)!;
    user.telegramChatId = parsed.data.telegramChatId;
    user.updatedAt = new Date().toISOString();
    logActivity(
      store,
      user.id,
      user.telegramChatId ? 'Telegram OTP linked' : 'Telegram OTP unlinked',
      'security',
      user.telegramChatId ? 'Saved authorized Telegram Chat ID for OTP delivery' : 'Removed linked Telegram Chat ID',
      req.session!.deviceLabel
    );
    saveStore(store);
    res.json({ user: sanitizeUser(user) });
  });

  app.post('/api/me/otp/test', requireAuth, async (req: AuthedRequest, res) => {
    if (!checkRateLimit(getClientKey(req, `otp_test_${req.user!.id}`), 5, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Wait a moment before sending another test code.' });
      return;
    }
    const channel = req.body?.channel === 'telegram' ? 'telegram' : req.body?.channel === 'email' ? 'email' : null;
    if (!channel) {
      res.status(400).json({ error: 'Select either email or telegram.' });
      return;
    }
    const code = generateNumericOtp();
    const delivery =
      channel === 'email'
        ? await sendEmailOtp(req.user!.email, code, 'Channel test')
        : await sendTelegramOtp(req.user!.telegramChatId, code, 'Channel test');
    if (!delivery.ok) {
      res.status(503).json({ error: delivery.error || 'Delivery failed.' });
      return;
    }
    const store = loadStore();
    logActivity(store, req.user!.id, 'OTP channel test sent', 'security', `Dispatched test code via ${channel}`, req.session!.deviceLabel);
    saveStore(store);
    res.json({ ok: true, message: `Test code sent via ${channel}.` });
  });

  app.post('/api/me/password', requireAuth, (req: AuthedRequest, res) => {
    const parsed = passwordChangeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password update.' });
      return;
    }
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.user!.id)!;
    if (!verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    user.passwordHash = hashPassword(parsed.data.newPassword);
    user.updatedAt = new Date().toISOString();
    let revokedCount = 0;
    if (parsed.data.revokeOtherSessions) {
      const before = store.sessions.length;
      store.sessions = store.sessions.filter(
        (s) => s.userId !== user.id || s.id === req.session!.id
      );
      revokedCount = before - store.sessions.length;
    }
    logActivity(
      store,
      user.id,
      'Password changed',
      'security',
      revokedCount > 0 ? `Revoked ${revokedCount} other session(s)` : 'Updated account password',
      req.session!.deviceLabel
    );
    pushNotification(
      store,
      user.id,
      'Password updated',
      'Your account password was changed successfully.',
      'security'
    );
    saveStore(store);
    res.json({ ok: true, revokedCount });
  });

  // --- TOTP 2FA (Authorized Authenticator App) ---
  app.post('/api/me/totp/setup', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.user!.id)!;
    const secret = generateBase32Secret(20);
    user.totpPendingEncryptedSecret = encryptSecret(secret);
    user.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({
      manualKey: secret,
      otpauthUri: buildOtpauthUri(user.email, secret),
    });
  });

  app.post('/api/me/totp/verify', requireAuth, (req: AuthedRequest, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.user!.id)!;
    if (!user.totpPendingEncryptedSecret) {
      res.status(400).json({ error: 'Start 2FA setup first to generate a setup key.' });
      return;
    }
    const secret = decryptSecret(user.totpPendingEncryptedSecret);
    if (!secret || !verifyTotpCode(secret, code)) {
      res.status(400).json({ error: 'That 6-digit code did not match. Check your device clock and try again.' });
      return;
    }
    user.totpEncryptedSecret = user.totpPendingEncryptedSecret;
    user.totpPendingEncryptedSecret = null;
    user.totpEnabled = true;
    user.updatedAt = new Date().toISOString();
    logActivity(store, user.id, 'Two-factor enabled', 'security', 'Linked an authorized authenticator app (TOTP)', req.session!.deviceLabel);
    pushNotification(
      store,
      user.id,
      'Two-factor authentication active',
      'Sign-ins and password recovery now require a 6-digit code from your authenticator app.',
      'security'
    );
    saveStore(store);
    res.json({ ok: true, user: sanitizeUser(user) });
  });

  app.post('/api/me/totp/disable', requireAuth, (req: AuthedRequest, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.user!.id)!;
    if (!verifyPassword(password, user.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (user.totpEncryptedSecret) {
      const secret = decryptSecret(user.totpEncryptedSecret);
      if (!secret || !verifyTotpCode(secret, code)) {
        res.status(400).json({ error: 'Enter a valid 6-digit code from your authenticator app.' });
        return;
      }
    }
    user.totpEnabled = false;
    user.totpEncryptedSecret = null;
    user.totpPendingEncryptedSecret = null;
    user.updatedAt = new Date().toISOString();
    logActivity(store, user.id, 'Two-factor disabled', 'security', 'Removed authenticator app verification', req.session!.deviceLabel);
    pushNotification(
      store,
      user.id,
      'Two-factor authentication removed',
      'Your account now signs in with email and password only.',
      'security'
    );
    saveStore(store);
    res.json({ ok: true, user: sanitizeUser(user) });
  });

  // --- Sessions ---
  app.get('/api/sessions', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const now = Date.now();
    const sessions = store.sessions
      .filter((s) => s.userId === req.user!.id && new Date(s.expiresAt).getTime() > now)
      .sort((a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime())
      .map((s) => ({
        id: s.id,
        deviceLabel: s.deviceLabel,
        createdAt: s.createdAt,
        lastActiveAt: s.lastActiveAt,
        expiresAt: s.expiresAt,
        isCurrent: s.id === req.session!.id,
      }));
    res.json({ sessions });
  });

  app.delete('/api/sessions/:id', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const target = store.sessions.find((s) => s.id === req.params.id && s.userId === req.user!.id);
    if (!target) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    store.sessions = store.sessions.filter((s) => s.id !== target.id);
    logActivity(store, req.user!.id, 'Session revoked', 'security', `Revoked ${target.deviceLabel}`, req.session!.deviceLabel);
    saveStore(store);
    res.json({ ok: true, revokedCurrent: target.id === req.session!.id });
  });

  app.post('/api/sessions/revoke-others', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const before = store.sessions.length;
    store.sessions = store.sessions.filter(
      (s) => s.userId !== req.user!.id || s.id === req.session!.id
    );
    const revoked = before - store.sessions.length;
    if (revoked > 0) {
      logActivity(store, req.user!.id, 'Revoked other sessions', 'security', `Signed out ${revoked} other device(s)`, req.session!.deviceLabel);
      saveStore(store);
    }
    res.json({ ok: true, revoked });
  });

  // --- Dashboard ---
  app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const userId = req.user!.id;
    const now = Date.now();
    const dayAgo = now - 24 * 60 * 60 * 1000;
    const userApis = store.apiConfigs.filter((a) => a.userId === userId);
    const userWabas = store.whatsappAccounts.filter((w) => w.userId === userId);
    const userIncidents = store.securityIncidents.filter((i) => i.userId === userId);
    const userNotifs = store.notifications.filter((n) => n.userId === userId);
    const userActivity = store.activityLog.filter((a) => a.userId === userId);
    const activeSessions = store.sessions.filter(
      (s) => s.userId === userId && new Date(s.expiresAt).getTime() > now
    );

    const days: { dateKey: string; label: string; events: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const dateKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      days.push({ dateKey, label, events: 0 });
    }
    for (const item of userActivity) {
      const key = item.createdAt.slice(0, 10);
      const slot = days.find((d) => d.dateKey === key);
      if (slot) slot.events += 1;
    }

    const reachableApis = userApis.filter((a) => a.lastStatus === 'reachable').length;
    const errorApis = userApis.filter((a) => a.lastStatus === 'error').length;
    const whatsappConnected = userWabas.filter((w) => w.status === 'connected').length;
    const whatsappErrors = userWabas.filter((w) => w.status === 'error').length;
    const openIncidentsList = userIncidents.filter(
      (i) => i.status === 'open' || i.status === 'under_review'
    );
    const highCriticalIncidents = openIncidentsList.filter(
      (i) => i.severity === 'high' || i.severity === 'critical'
    ).length;

    // Rule-based security findings derived strictly from real user records
    const securityFindings: {
      id: string;
      severity: 'info' | 'warning' | 'critical';
      title: string;
      detail: string;
      actionTab: 'home' | 'security' | 'apis' | 'alerts' | 'account';
      actionSection?: string;
    }[] = [];

    const failed2faRecent = userActivity.filter(
      (a) => a.action === 'Failed 2FA verification' && new Date(a.createdAt).getTime() >= dayAgo
    ).length;
    if (failed2faRecent > 0) {
      securityFindings.push({
        id: 'failed-2fa',
        severity: failed2faRecent >= 3 ? 'critical' : 'warning',
        title: `${failed2faRecent} failed 2FA attempt${failed2faRecent === 1 ? '' : 's'} (24h)`,
        detail: 'Review active sessions and rotate your password if you did not initiate these sign-ins.',
        actionTab: 'account',
        actionSection: 'security',
      });
    }
    if (highCriticalIncidents > 0) {
      securityFindings.push({
        id: 'high-incidents',
        severity: 'critical',
        title: `${highCriticalIncidents} high-priority open incident${highCriticalIncidents === 1 ? '' : 's'}`,
        detail: 'Open the manual review queue to inspect documented events and official reporting steps.',
        actionTab: 'security',
        actionSection: 'incidents',
      });
    }
    if (whatsappErrors > 0) {
      securityFindings.push({
        id: 'waba-errors',
        severity: 'warning',
        title: `${whatsappErrors} WhatsApp integration${whatsappErrors === 1 ? '' : 's'} reporting errors`,
        detail: 'Check System User token permissions and Phone Number ID connectivity.',
        actionTab: 'security',
        actionSection: 'whatsapp',
      });
    }
    if (errorApis > 0) {
      securityFindings.push({
        id: 'api-errors',
        severity: 'warning',
        title: `${errorApis} API endpoint${errorApis === 1 ? '' : 's'} unreachable`,
        detail: 'Run connection diagnostics to inspect HTTP status codes and timeouts.',
        actionTab: 'apis',
      });
    }
    if (!req.user!.totpEnabled) {
      securityFindings.push({
        id: 'no-2fa',
        severity: 'info',
        title: 'Two-factor authentication is off',
        detail: 'Pair an authenticator app (RFC 6238) to protect sign-ins and account recovery.',
        actionTab: 'account',
        actionSection: 'security',
      });
    }
    if (activeSessions.length > 2) {
      securityFindings.push({
        id: 'many-sessions',
        severity: 'info',
        title: `${activeSessions.length} active device sessions`,
        detail: 'Revoke unrecognized devices from Account Security.',
        actionTab: 'account',
        actionSection: 'security',
      });
    }

    res.json({
      stats: {
        activeSessions: activeSessions.length,
        configuredApis: userApis.length,
        reachableApis,
        errorApis,
        unreadNotifications: userNotifs.filter((n) => !n.read).length,
        totalActivity: userActivity.length,
        twoFactorActive: req.user!.totpEnabled,
        whatsappTotal: userWabas.length,
        whatsappConnected,
        whatsappErrors,
        openIncidents: openIncidentsList.length,
        highCriticalIncidents,
      },
      securityFindings,
      activitySeries: days,
      recentActivity: userActivity.slice(0, 6),
      recentNotifications: userNotifs.slice(0, 4),
      providers: getProviderCapabilities(),
    });
  });

  // --- Authorized WhatsApp Business Cloud API Integrations ---
  app.get('/api/whatsapp/accounts', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const accounts = store.whatsappAccounts
      .filter((a) => a.userId === req.user!.id)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map(sanitizeWhatsAppAccount);
    res.json({ accounts });
  });

  app.post('/api/whatsapp/accounts', requireAuth, (req: AuthedRequest, res) => {
    const parsed = whatsappAccountCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid WhatsApp integration details.' });
      return;
    }
    const store = loadStore();
    const now = new Date().toISOString();
    const rawToken = parsed.data.accessToken || '';
    const record: WhatsAppAccountRecord = {
      id: newId('waba'),
      userId: req.user!.id,
      label: parsed.data.label,
      displayPhoneNumber: parsed.data.displayPhoneNumber || '',
      phoneNumberId: parsed.data.phoneNumberId,
      wabaId: parsed.data.wabaId || '',
      verifiedName: '',
      apiVersion: parsed.data.apiVersion || 'v21.0',
      tokenEncrypted: rawToken ? encryptSecret(rawToken) : '',
      tokenPreview: rawToken ? maskSecret(rawToken) : '',
      status: 'unverified',
      qualityRating: 'UNKNOWN',
      lastError: null,
      lastCheckedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    store.whatsappAccounts.push(record);
    logActivity(
      store,
      req.user!.id,
      'WhatsApp account added',
      'security',
      `Registered ${record.label} (Phone ID ${record.phoneNumberId})`,
      req.session!.deviceLabel
    );
    saveStore(store);
    res.status(201).json({ account: sanitizeWhatsAppAccount(record) });
  });

  app.patch('/api/whatsapp/accounts/:id', requireAuth, (req: AuthedRequest, res) => {
    const parsed = whatsappAccountUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update.' });
      return;
    }
    const store = loadStore();
    const record = store.whatsappAccounts.find((a) => a.id === req.params.id && a.userId === req.user!.id);
    if (!record) {
      res.status(404).json({ error: 'WhatsApp integration not found.' });
      return;
    }
    if (parsed.data.label !== undefined) record.label = parsed.data.label;
    if (parsed.data.displayPhoneNumber !== undefined) record.displayPhoneNumber = parsed.data.displayPhoneNumber;
    if (parsed.data.phoneNumberId !== undefined) record.phoneNumberId = parsed.data.phoneNumberId;
    if (parsed.data.wabaId !== undefined) record.wabaId = parsed.data.wabaId;
    if (parsed.data.apiVersion !== undefined) record.apiVersion = parsed.data.apiVersion;
    if (!parsed.data.keepExistingToken && parsed.data.accessToken !== undefined) {
      const rawToken = parsed.data.accessToken;
      record.tokenEncrypted = rawToken ? encryptSecret(rawToken) : '';
      record.tokenPreview = rawToken ? maskSecret(rawToken) : '';
    }
    record.updatedAt = new Date().toISOString();
    logActivity(store, req.user!.id, 'WhatsApp account updated', 'security', `Updated ${record.label}`, req.session!.deviceLabel);
    saveStore(store);
    res.json({ account: sanitizeWhatsAppAccount(record) });
  });

  app.delete('/api/whatsapp/accounts/:id', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const record = store.whatsappAccounts.find((a) => a.id === req.params.id && a.userId === req.user!.id);
    if (!record) {
      res.status(404).json({ error: 'WhatsApp integration not found.' });
      return;
    }
    store.whatsappAccounts = store.whatsappAccounts.filter((a) => a.id !== record.id);
    logActivity(store, req.user!.id, 'WhatsApp account removed', 'security', `Removed ${record.label}`, req.session!.deviceLabel);
    saveStore(store);
    res.json({ ok: true });
  });

  app.post('/api/whatsapp/accounts/:id/check', requireAuth, async (req: AuthedRequest, res) => {
    const store = loadStore();
    const record = store.whatsappAccounts.find((a) => a.id === req.params.id && a.userId === req.user!.id);
    if (!record) {
      res.status(404).json({ error: 'WhatsApp integration not found.' });
      return;
    }
    const token = record.tokenEncrypted ? decryptSecret(record.tokenEncrypted) : null;
    if (!token) {
      record.status = 'error';
      record.lastError = 'No encrypted System User token saved for this account.';
      record.lastCheckedAt = new Date().toISOString();
      record.updatedAt = record.lastCheckedAt;
      saveStore(store);
      res.status(400).json({ error: record.lastError, account: sanitizeWhatsAppAccount(record) });
      return;
    }
    if (!/^v\d{2}\.\d$/.test(record.apiVersion) || !/^\d{5,30}$/.test(record.phoneNumberId)) {
      res.status(400).json({ error: 'Invalid API version or Phone Number ID format.' });
      return;
    }

    const graphUrl = `https://graph.facebook.com/${record.apiVersion}/${record.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
      const upstream = await fetch(graphUrl, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        redirect: 'error',
        signal: controller.signal,
      });
      const body = (await upstream.json().catch(() => ({}))) as {
        display_phone_number?: string;
        verified_name?: string;
        quality_rating?: string;
        error?: { message?: string };
      };
      const now = new Date().toISOString();
      record.lastCheckedAt = now;
      record.updatedAt = now;

      if (!upstream.ok) {
        record.status = 'error';
        record.lastError = body.error?.message || `Meta Graph API returned HTTP ${upstream.status}.`;
        logActivity(store, req.user!.id, 'WhatsApp check failed', 'security', `${record.label}: ${record.lastError}`, req.session!.deviceLabel);
        if (req.user!.securityAlerts) {
          pushNotification(store, req.user!.id, 'WhatsApp check failed', `${record.label}: ${record.lastError}`, 'security');
        }
        saveStore(store);
        res.json({ account: sanitizeWhatsAppAccount(record), error: record.lastError });
        return;
      }

      record.status = 'connected';
      record.lastError = null;
      if (typeof body.display_phone_number === 'string') record.displayPhoneNumber = body.display_phone_number;
      if (typeof body.verified_name === 'string') record.verifiedName = body.verified_name;
      if (typeof body.quality_rating === 'string') record.qualityRating = body.quality_rating;
      logActivity(
        store,
        req.user!.id,
        'WhatsApp account verified',
        'security',
        `${record.label} connected (${record.verifiedName || record.phoneNumberId}, quality: ${record.qualityRating})`,
        req.session!.deviceLabel
      );
      saveStore(store);
      res.json({ account: sanitizeWhatsAppAccount(record) });
    } catch (err) {
      const now = new Date().toISOString();
      record.status = 'error';
      record.lastCheckedAt = now;
      record.updatedAt = now;
      record.lastError =
        err instanceof Error && err.name === 'AbortError'
          ? 'Meta Graph API request timed out after 6 seconds.'
          : 'Could not reach graph.facebook.com.';
      logActivity(store, req.user!.id, 'WhatsApp check failed', 'security', `${record.label}: ${record.lastError}`, req.session!.deviceLabel);
      saveStore(store);
      res.json({ account: sanitizeWhatsAppAccount(record), error: record.lastError });
    } finally {
      clearTimeout(timeout);
    }
  });

  // --- Security Incident & Manual Review Log ---
  app.get('/api/security/incidents', requireAuth, (req: AuthedRequest, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const severity = typeof req.query.severity === 'string' ? req.query.severity : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const store = loadStore();
    let items = store.securityIncidents
      .filter((i) => i.userId === req.user!.id)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    if (status !== 'all') items = items.filter((i) => i.status === status);
    if (severity !== 'all') items = items.filter((i) => i.severity === severity);
    if (q) {
      items = items.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q) ||
          i.referenceContact.toLowerCase().includes(q) ||
          i.category.toLowerCase().includes(q)
      );
    }
    res.json({ incidents: items });
  });

  app.post('/api/security/incidents', requireAuth, (req: AuthedRequest, res) => {
    const parsed = incidentCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid incident details.' });
      return;
    }
    const store = loadStore();
    const now = new Date().toISOString();
    const record: SecurityIncidentRecord = {
      id: newId('inc'),
      userId: req.user!.id,
      title: parsed.data.title,
      category: parsed.data.category,
      severity: parsed.data.severity,
      status: 'open',
      referenceContact: parsed.data.referenceContact || '',
      description: parsed.data.description,
      reviewNotes: '',
      evidenceRef: parsed.data.evidenceRef || '',
      whatsappAccountId: parsed.data.whatsappAccountId || null,
      createdAt: now,
      updatedAt: now,
    };
    store.securityIncidents.unshift(record);
    logActivity(
      store,
      req.user!.id,
      'Security incident logged',
      'security',
      `[${record.severity.toUpperCase()}] ${record.title}`,
      req.session!.deviceLabel
    );
    if (req.user!.securityAlerts && (record.severity === 'high' || record.severity === 'critical')) {
      pushNotification(
        store,
        req.user!.id,
        `New ${record.severity} security incident`,
        record.title,
        'security'
      );
    }
    saveStore(store);
    res.status(201).json({ incident: record });
  });

  app.patch('/api/security/incidents/:id', requireAuth, (req: AuthedRequest, res) => {
    const parsed = incidentUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid incident update.' });
      return;
    }
    const store = loadStore();
    const record = store.securityIncidents.find((i) => i.id === req.params.id && i.userId === req.user!.id);
    if (!record) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }
    if (parsed.data.status !== undefined) record.status = parsed.data.status;
    if (parsed.data.severity !== undefined) record.severity = parsed.data.severity;
    if (parsed.data.reviewNotes !== undefined) record.reviewNotes = parsed.data.reviewNotes;
    record.updatedAt = new Date().toISOString();
    logActivity(
      store,
      req.user!.id,
      'Incident review updated',
      'security',
      `${record.title} → ${record.status.replace('_', ' ')}`,
      req.session!.deviceLabel
    );
    saveStore(store);
    res.json({ incident: record });
  });

  app.delete('/api/security/incidents/:id', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const record = store.securityIncidents.find((i) => i.id === req.params.id && i.userId === req.user!.id);
    if (!record) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }
    store.securityIncidents = store.securityIncidents.filter((i) => i.id !== record.id);
    logActivity(store, req.user!.id, 'Incident removed', 'security', `Removed "${record.title}"`, req.session!.deviceLabel);
    saveStore(store);
    res.json({ ok: true });
  });

  // --- API Configuration ---
  app.get('/api/apis', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const items = store.apiConfigs
      .filter((a) => a.userId === req.user!.id)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map(sanitizeApiConfig);
    res.json({ apis: items });
  });

  app.post('/api/apis', requireAuth, (req: AuthedRequest, res) => {
    const parsed = apiConfigCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid API configuration.' });
      return;
    }
    const urlCheck = validateUrlSyntaxOnly(parsed.data.baseUrl);
    if (!urlCheck.ok) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }
    const store = loadStore();
    const now = new Date().toISOString();
    const rawKey = parsed.data.apiKey || '';
    const record = {
      id: newId('api'),
      userId: req.user!.id,
      name: parsed.data.name,
      category: parsed.data.category || 'general',
      baseUrl: urlCheck.url!.toString().replace(/\/$/, ''),
      authType: parsed.data.authType,
      headerName: parsed.data.headerName || 'X-API-Key',
      keyEncrypted: rawKey ? encryptSecret(rawKey) : '',
      keyPreview: rawKey ? maskSecret(rawKey) : '',
      enabled: parsed.data.enabled,
      lastStatus: 'untested' as const,
      lastHttpCode: null,
      lastLatencyMs: null,
      lastError: null,
      lastCheckedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    store.apiConfigs.push(record);
    logActivity(store, req.user!.id, 'API endpoint added', 'api', `Added ${record.name} (${record.baseUrl})`, req.session!.deviceLabel);
    if (req.user!.apiAlerts) {
      pushNotification(store, req.user!.id, 'API endpoint added', `${record.name} is saved and ready for connectivity checks.`, 'api');
    }
    saveStore(store);
    res.status(201).json({ api: sanitizeApiConfig(record) });
  });

  app.patch('/api/apis/:id', requireAuth, (req: AuthedRequest, res) => {
    const parsed = apiConfigUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid API update.' });
      return;
    }
    const store = loadStore();
    const record = store.apiConfigs.find((a) => a.id === req.params.id && a.userId === req.user!.id);
    if (!record) {
      res.status(404).json({ error: 'API configuration not found.' });
      return;
    }
    if (parsed.data.baseUrl !== undefined) {
      const urlCheck = validateUrlSyntaxOnly(parsed.data.baseUrl);
      if (!urlCheck.ok) {
        res.status(400).json({ error: urlCheck.error });
        return;
      }
      record.baseUrl = urlCheck.url!.toString().replace(/\/$/, '');
    }
    if (parsed.data.name !== undefined) record.name = parsed.data.name;
    if (parsed.data.category !== undefined) record.category = parsed.data.category;
    if (parsed.data.authType !== undefined) record.authType = parsed.data.authType;
    if (parsed.data.headerName !== undefined) record.headerName = parsed.data.headerName || 'X-API-Key';
    if (parsed.data.enabled !== undefined) record.enabled = parsed.data.enabled;

    if (!parsed.data.keepExistingKey && parsed.data.apiKey !== undefined) {
      const rawKey = parsed.data.apiKey;
      record.keyEncrypted = rawKey ? encryptSecret(rawKey) : '';
      record.keyPreview = rawKey ? maskSecret(rawKey) : '';
    }
    record.updatedAt = new Date().toISOString();
    logActivity(store, req.user!.id, 'API endpoint updated', 'api', `Updated ${record.name}`, req.session!.deviceLabel);
    saveStore(store);
    res.json({ api: sanitizeApiConfig(record) });
  });

  app.delete('/api/apis/:id', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const record = store.apiConfigs.find((a) => a.id === req.params.id && a.userId === req.user!.id);
    if (!record) {
      res.status(404).json({ error: 'API configuration not found.' });
      return;
    }
    store.apiConfigs = store.apiConfigs.filter((a) => a.id !== record.id);
    logActivity(store, req.user!.id, 'API endpoint deleted', 'api', `Removed ${record.name}`, req.session!.deviceLabel);
    saveStore(store);
    res.json({ ok: true });
  });

  app.post('/api/apis/:id/test', requireAuth, async (req: AuthedRequest, res) => {
    const store = loadStore();
    const record = store.apiConfigs.find((a) => a.id === req.params.id && a.userId === req.user!.id);
    if (!record) {
      res.status(404).json({ error: 'API configuration not found.' });
      return;
    }
    const safeCheck = await validateSafeExternalUrl(record.baseUrl);
    if (!safeCheck.ok || !safeCheck.url) {
      record.lastStatus = 'error';
      record.lastHttpCode = null;
      record.lastLatencyMs = null;
      record.lastError = safeCheck.error || 'Endpoint URL blocked.';
      record.lastCheckedAt = new Date().toISOString();
      saveStore(store);
      res.status(400).json({ error: record.lastError, api: sanitizeApiConfig(record) });
      return;
    }

    const headers: Record<string, string> = { Accept: 'application/json, text/plain, */*' };
    if (record.authType !== 'none' && record.keyEncrypted) {
      const key = decryptSecret(record.keyEncrypted);
      if (key) {
        if (record.authType === 'bearer') {
          headers.Authorization = `Bearer ${key}`;
        } else if (record.authType === 'header') {
          headers[record.headerName || 'X-API-Key'] = key;
        }
      }
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const start = Date.now();
    try {
      const upstream = await fetch(safeCheck.url.toString(), {
        method: 'GET',
        headers,
        redirect: 'error',
        signal: controller.signal,
      });
      const latencyMs = Date.now() - start;
      record.lastStatus = upstream.status < 500 ? 'reachable' : 'error';
      record.lastHttpCode = upstream.status;
      record.lastLatencyMs = latencyMs;
      record.lastError = upstream.status >= 500 ? `Server responded HTTP ${upstream.status}` : null;
      record.lastCheckedAt = new Date().toISOString();
      record.updatedAt = record.lastCheckedAt;
      logActivity(
        store,
        req.user!.id,
        'API connectivity check',
        'api',
        `${record.name} responded HTTP ${upstream.status} in ${latencyMs} ms`,
        req.session!.deviceLabel
      );
      if (upstream.status >= 500 && req.user!.apiAlerts) {
        pushNotification(store, req.user!.id, 'API check returned error', `${record.name} responded HTTP ${upstream.status}.`, 'api');
      }
      saveStore(store);
      res.json({ api: sanitizeApiConfig(record), status: upstream.status, latencyMs });
    } catch (err) {
      const latencyMs = Date.now() - start;
      const reason = err instanceof Error && err.name === 'AbortError' ? 'Timed out after 6 seconds' : 'Could not reach endpoint';
      record.lastStatus = 'error';
      record.lastHttpCode = null;
      record.lastLatencyMs = latencyMs;
      record.lastError = reason;
      record.lastCheckedAt = new Date().toISOString();
      record.updatedAt = record.lastCheckedAt;
      logActivity(store, req.user!.id, 'API check failed', 'api', `${record.name}: ${reason}`, req.session!.deviceLabel);
      if (req.user!.apiAlerts) {
        pushNotification(store, req.user!.id, 'API unreachable', `${record.name}: ${reason}`, 'api');
      }
      saveStore(store);
      res.json({ api: sanitizeApiConfig(record), error: reason, latencyMs });
    } finally {
      clearTimeout(timeout);
    }
  });

  // --- Notifications ---
  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    const filter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
    const store = loadStore();
    let items = store.notifications.filter((n) => n.userId === req.user!.id);
    if (filter === 'unread') {
      items = items.filter((n) => !n.read);
    } else if (['security', 'system', 'api', 'account'].includes(filter)) {
      items = items.filter((n) => n.category === filter);
    }
    res.json({
      notifications: items,
      unreadCount: store.notifications.filter((n) => n.userId === req.user!.id && !n.read).length,
    });
  });

  app.post('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    const parsed = notificationCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid notification.' });
      return;
    }
    const store = loadStore();
    pushNotification(store, req.user!.id, parsed.data.title, parsed.data.message, parsed.data.category);
    logActivity(store, req.user!.id, 'Notification created', 'notification', parsed.data.title, req.session!.deviceLabel);
    saveStore(store);
    res.status(201).json({ notification: store.notifications.find((n) => n.userId === req.user!.id) });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    const read = typeof req.body?.read === 'boolean' ? req.body.read : true;
    const store = loadStore();
    const item = store.notifications.find((n) => n.id === req.params.id && n.userId === req.user!.id);
    if (!item) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    item.read = read;
    saveStore(store);
    res.json({ notification: item });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    let updated = 0;
    for (const n of store.notifications) {
      if (n.userId === req.user!.id && !n.read) {
        n.read = true;
        updated += 1;
      }
    }
    saveStore(store);
    res.json({ ok: true, updated });
  });

  app.delete('/api/notifications/:id', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const exists = store.notifications.some((n) => n.id === req.params.id && n.userId === req.user!.id);
    if (!exists) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    store.notifications = store.notifications.filter((n) => !(n.id === req.params.id && n.userId === req.user!.id));
    saveStore(store);
    res.json({ ok: true });
  });

  // --- Activity History ---
  app.get('/api/activity', requireAuth, (req: AuthedRequest, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const store = loadStore();
    let items = store.activityLog.filter((a) => a.userId === req.user!.id);
    if (category !== 'all') {
      items = items.filter((a) => a.category === category);
    }
    if (q) {
      items = items.filter(
        (a) =>
          a.action.toLowerCase().includes(q) ||
          a.detail.toLowerCase().includes(q) ||
          a.deviceLabel.toLowerCase().includes(q)
      );
    }
    res.json({ activity: items.slice(0, 200) });
  });

  // --- Data Export ---
  app.get('/api/export', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const userId = req.user!.id;
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'VELVORA',
      profile: sanitizeUser(req.user!),
      sessions: store.sessions
        .filter((s) => s.userId === userId)
        .map((s) => ({ id: s.id, deviceLabel: s.deviceLabel, createdAt: s.createdAt, lastActiveAt: s.lastActiveAt })),
      apiConfigurations: store.apiConfigs.filter((a) => a.userId === userId).map(sanitizeApiConfig),
      whatsappAccounts: store.whatsappAccounts
        .filter((w) => w.userId === userId)
        .map(sanitizeWhatsAppAccount),
      securityIncidents: store.securityIncidents.filter((i) => i.userId === userId),
      notifications: store.notifications.filter((n) => n.userId === userId),
      activityHistory: store.activityLog.filter((a) => a.userId === userId),
    };
    res.setHeader('Content-Disposition', 'attachment; filename="velvora-account-export.json"');
    res.json(payload);
  });

  app.get('/api/android/checklist', (_req, res) => {
    res.json({
      appId: 'com.velvora.app',
      appName: 'VELVORA',
      minSdk: 24,
      targetSdk: 35,
      workflowPath: '.github/workflows/build-android-apk.yml',
      guidePath: 'ANDROID_BUILD.md',
      capacitorConfig: 'capacitor.config.json',
    });
  });

  // Ensure unknown /api routes return JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    process.env.DISABLE_HMR = process.env.DISABLE_HMR || 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    if (process.env.DISABLE_HMR === 'true') {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript');
        res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || !queryToInject) return url;
  const hashIndex = url.indexOf('#');
  const hash = hashIndex >= 0 ? url.slice(hashIndex) : '';
  const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const sep = base.includes('?') ? '&' : '?';
  return base + sep + queryToInject + hash;
}
export class ErrorOverlay extends HTMLElement {}
if (typeof customElements !== 'undefined' && !customElements.get('vite-error-overlay')) {
  customElements.define('vite-error-overlay', ErrorOverlay);
}
`);
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(503).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VELVORA server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VELVORA server:', err);
  process.exit(1);
});
