// Email sign-in for the VoiceLink OS console. Hackathon mode: any well-formed email
// signs in directly (no password, no code). The session is an HMAC-signed cookie,
// and each account gets a derived API key for the MCP endpoint and the SDK.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const COOKIE = 'vos_session';
const secret = () => process.env.AUTH_SECRET || 'dev-only-secret-change-me';
const mac = (s: string) => createHmac('sha256', secret()).update(s).digest('base64url');
const b64 = (s: string) => Buffer.from(s).toString('base64url');
const unb64 = (s: string) => Buffer.from(s, 'base64url').toString();
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const validEmail = (e: unknown): e is string => typeof e === 'string' && e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

export function sessionToken(email: string) {
  const body = b64(JSON.stringify({ e: email.toLowerCase(), t: Date.now() }));
  return `${body}.${mac('s:' + body)}`;
}

export function readSession(token: string | undefined): string | null {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig || !same(sig, mac('s:' + body))) return null;
  try {
    const { e, t } = JSON.parse(unb64(body));
    return Date.now() - t < 30 * 864e5 && validEmail(e) ? e : null;
  } catch { return null; }
}

/** The account's API key, used as a Bearer token by agents and the SDK. */
export const apiKey = (email: string) => `vos_${b64(email.toLowerCase())}_${mac('k:' + email.toLowerCase()).slice(0, 24)}`;

export function readKey(header: string | null): string | null {
  const k = header?.replace(/^Bearer\s+/i, '').trim();
  const m = k?.match(/^vos_([A-Za-z0-9_-]+)_([A-Za-z0-9_-]{24})$/);
  if (!m) return null;
  try {
    const email = unb64(m[1]);
    return validEmail(email) && same(m[2], mac('k:' + email).slice(0, 24)) ? email : null;
  } catch { return null; }
}
