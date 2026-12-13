import { origin } from '@/lib/oauth';
export const dynamic = 'force-dynamic';
export function GET(req: Request) {
  const o = origin(req);
  return Response.json({ resource: `${o}/api/mcp`, authorization_servers: [o], scopes_supported: ['voiceos'], bearer_methods_supported: ['header'], resource_name: 'VoiceLink OS' }, { headers: { 'access-control-allow-origin': '*' } });
}
