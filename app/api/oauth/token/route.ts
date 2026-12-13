import { readClient, redeemCode, redeemRefresh, tokenResponse } from '@/lib/oauth';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'cache-control': 'no-store' };
const bad = (error: string, d?: string) => Response.json({ error, error_description: d }, { status: 400, headers: cors });
export const OPTIONS = () => new Response(null, { status: 204, headers: cors });
export async function POST(req: Request) {
  const ct = req.headers.get('content-type') ?? '';
  const p: Record<string, string> = ct.includes('json') ? await req.json().catch(() => ({})) : Object.fromEntries(new URLSearchParams(await req.text()));
  const clientId = p.client_id ?? '';
  if (!readClient(clientId)) return bad('invalid_client');
  if (p.grant_type === 'authorization_code') {
    const email = redeemCode(p.code, clientId, p.redirect_uri ?? '', p.code_verifier);
    return email ? Response.json(tokenResponse(clientId, email), { headers: cors }) : bad('invalid_grant', 'Code expired, already used elsewhere, or PKCE check failed.');
  }
  if (p.grant_type === 'refresh_token') {
    const email = redeemRefresh(p.refresh_token, clientId);
    return email ? Response.json(tokenResponse(clientId, email), { headers: cors }) : bad('invalid_grant');
  }
  return bad('unsupported_grant_type');
}
