// OAuth 2.1 for the MCP endpoint, so Claude, ChatGPT and other MCP clients can
// connect with one click instead of a pasted key. Stateless: client ids, codes
// and refresh tokens are HMAC-signed, so no database is needed.
//   discovery  /.well-known/oauth-protected-resource, /.well-known/oauth-authorization-server
//   register   POST /api/oauth/register   (dynamic client registration, RFC 7591)
//   authorize  GET  /oauth/authorize      (consent page; uses the normal VoiceLink OS sign-in)
//   token      POST /api/oauth/token      (authorization_code with PKCE S256, refresh_token)
// The access token is the account's VoiceLink OS key, which /api/mcp already accepts.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { apiKey } from './auth';

const secret = () => process.env.AUTH_SECRET || 'dev-only-secret-change-me';
const mac = (s: string) => createHmac('sha256', secret()).update(s).digest('base64url');
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

function seal(kind: string, o: object) { const body = b64(o); return `${body}.${mac(`${kind}:${body}`)}`; }
function open<T>(kind: string, token: unknown): T | null {
  if (typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig || !same(sig, mac(`${kind}:${body}`))) return null;
  try { return JSON.parse(Buffer.from(body, 'base64url').toString()) as T; } catch { return null; }
}

export const origin = (req: Request) => {
  const h = req.headers;
  return `${h.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '')}://${h.get('x-forwarded-host') ?? h.get('host')}`;
};

// ---------- clients ----------
export type Client = { n: string; r: string[] };
const okRedirect = (u: string) => {
  try {
    const x = new URL(u);
    if (x.protocol === 'https:') return true;
    if (x.protocol === 'http:') return x.hostname === 'localhost' || x.hostname === '127.0.0.1';
    return !['javascript:', 'data:', 'file:', 'vbscript:', 'blob:'].includes(x.protocol); // desktop apps use custom schemes
  } catch { return false; }
};
export function registerClient(name: string, redirects: unknown): string | null {
  if (!Array.isArray(redirects) || !redirects.length || redirects.length > 10 || !redirects.every((r) => typeof r === 'string' && okRedirect(r))) return null;
  return seal('client', { n: String(name || 'MCP client').slice(0, 60), r: redirects } satisfies Client);
}
export const readClient = (id: unknown) => open<Client>('client', id);

// ---------- codes and tokens ----------
type Code = { c: string; e: string; r: string; p: string; x: number };
export const issueCode = (clientId: string, email: string, redirect: string, challenge: string) =>
  seal('code', { c: mac(clientId).slice(0, 16), e: email, r: redirect, p: challenge, x: Date.now() + 5 * 60_000 } satisfies Code);

export function redeemCode(code: unknown, clientId: string, redirect: string, verifier: unknown): string | null {
  const c = open<Code>('code', code);
  if (!c || Date.now() > c.x || c.c !== mac(clientId).slice(0, 16) || c.r !== redirect || typeof verifier !== 'string') return null;
  const s256 = createHash('sha256').update(verifier).digest('base64url');
  return same(s256, c.p) ? c.e : null;
}

type Refresh = { c: string; e: string };
export const issueRefresh = (clientId: string, email: string) => seal('refresh', { c: mac(clientId).slice(0, 16), e: email } satisfies Refresh);
export function redeemRefresh(token: unknown, clientId: string): string | null {
  const r = open<Refresh>('refresh', token);
  return r && r.c === mac(clientId).slice(0, 16) ? r.e : null;
}

export const tokenResponse = (clientId: string, email: string) => ({
  access_token: apiKey(email), token_type: 'Bearer', expires_in: 30 * 86400, refresh_token: issueRefresh(clientId, email), scope: 'voiceos',
});
