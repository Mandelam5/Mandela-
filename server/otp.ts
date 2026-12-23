import crypto from 'crypto';

export function generateNumericOtp(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function hashOtpCode(challengeId: string, code: string): string {
  return crypto.createHash('sha256').update(`${challengeId}:${code}`).digest('hex');
}

export function verifyOtpHash(challengeId: string, rawCode: string, expectedHash: string): boolean {
  const code = rawCode.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code)) return false;
  const candidate = Buffer.from(hashOtpCode(challengeId, code), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export async function sendEmailOtp(
  toEmail: string,
  code: string,
  purposeLabel: string
): Promise<{ ok: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.OTP_EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    return {
      ok: false,
      error: 'Email OTP delivery is not configured on this server. Set RESEND_API_KEY and OTP_EMAIL_FROM.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [toEmail],
        subject: `VELVORA verification code (${purposeLabel})`,
        text: `Your VELVORA 6-digit verification code is ${code}. It expires in 10 minutes. If you did not request this, ignore this message.`,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `Email provider rejected delivery (HTTP ${res.status}).` };
    }
    return { ok: true };
  } catch (err) {
    const reason = err instanceof Error && err.name === 'AbortError' ? 'Email request timed out.' : 'Could not reach email provider.';
    return { ok: false, error: reason };
  } finally {
    clearTimeout(timeout);
  }
}

export async function sendTelegramOtp(
  chatId: string,
  code: string,
  purposeLabel: string
): Promise<{ ok: boolean; error?: string }> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) {
    return {
      ok: false,
      error: 'Telegram OTP delivery is not configured on this server. Set TELEGRAM_BOT_TOKEN.',
    };
  }
  const cleanChat = chatId.trim();
  if (!/^-?\d{5,20}$/.test(cleanChat)) {
    return {
      ok: false,
      error: 'No valid Telegram Chat ID is linked to this account.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: cleanChat,
        text: `VELVORA ${purposeLabel}\nYour 6-digit verification code: ${code}\nExpires in 10 minutes. Never share this code.`,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `Telegram Bot API rejected delivery (HTTP ${res.status}).` };
    }
    return { ok: true };
  } catch (err) {
    const reason = err instanceof Error && err.name === 'AbortError' ? 'Telegram request timed out.' : 'Could not reach Telegram Bot API.';
    return { ok: false, error: reason };
  } finally {
    clearTimeout(timeout);
  }
}
