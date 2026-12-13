import { registerClient } from '@/lib/oauth';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' };
export const OPTIONS = () => new Response(null, { status: 204, headers: cors });
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const id = registerClient(b.client_name, b.redirect_uris);
  if (!id) return Response.json({ error: 'invalid_redirect_uri' }, { status: 400, headers: cors });
  return Response.json({
    client_id: id, client_name: b.client_name ?? 'MCP client', redirect_uris: b.redirect_uris, client_id_issued_at: Math.floor(Date.now() / 1000),
    grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none',
  }, { status: 201, headers: cors });
}
