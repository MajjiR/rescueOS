// VoiceLink OS MCP server (streamable HTTP, JSON responses). Any MCP-capable agent
// (Claude, ChatGPT, Gemini, Grok, Cursor...) connects here with its VoiceLink OS key.
// Reports filed here go through the same understanding step as the radio and still
// wait for an officer: nothing is dispatched by an agent.
import { origin } from '@/lib/oauth';
import { readKey } from '@/lib/auth';
import { APPS } from '@/lib/os/apps';
import { hasOp, listOps, say, snapshot, withOp } from '@/lib/store';
import { understand } from '@/lib/mind';
import { englishOf } from '@/lib/sarvam';

export const dynamic = 'force-dynamic';

const TOOLS = [
  { name: 'list_apps', description: 'List the VoiceLink OS agent apps (RescueOS, PoliceOS, FireOS, EventOS, IndustryOS, MineOS).', inputSchema: { type: 'object', properties: {} } },
  { name: 'list_operations', description: 'List live RescueOS operations with their join codes and counts.', inputSchema: { type: 'object', properties: {} } },
  { name: 'get_incidents', description: 'Get the open incidents of a RescueOS operation, highest priority first.', inputSchema: { type: 'object', properties: { code: { type: 'string', description: 'Operation join code' } }, required: ['code'] } },
  { name: 'file_report', description: 'File a spoken or written field report into an operation. It is understood and queued for an officer to review; nothing is dispatched automatically.', inputSchema: { type: 'object', properties: { code: { type: 'string' }, text: { type: 'string', description: 'What was said, in Telugu, Hindi or English' }, from: { type: 'string', description: 'Who reported it' } }, required: ['code', 'text'] } },
];

const ok = (id: unknown, result: unknown) => Response.json({ jsonrpc: '2.0', id, result });
const err = (id: unknown, code: number, message: string, status = 200, headers?: HeadersInit) => Response.json({ jsonrpc: '2.0', id, error: { code, message } }, { status, headers });
const text = (v: unknown) => ({ content: [{ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v, null, 2) }] });

async function call(name: string, a: Record<string, unknown>, who: string) {
  if (name === 'list_apps') return text(APPS.map(({ slug, name, tagline, status }) => ({ slug, name, tagline, status })));
  if (name === 'list_operations') return text((await listOps()).map(({ code, name, incidents, reports, simulated }) => ({ code, name, incidents, reports, simulated })));
  const code = String(a.code ?? '');
  if (!(await hasOp(code))) return { ...text(`No operation with code ${a.code}. Call list_operations first.`), isError: true };
  if (name === 'get_incidents') {
    const s = (await withOp(code, (op) => snapshot(op, null, 'http')))!.result;
    return text(s.incidents.filter((i) => i.status === 'open').sort((x, y) => x.priority - y.priority).map((i) => ({ id: i.id, priority: `P${i.priority}`, place: i.fields.landmark, people: i.fields.people, critical: i.fields.critical, needs: i.fields.needs, blocked: i.fields.blocked })));
  }
  if (name === 'file_report') {
    const words = String(a.text ?? '').slice(0, 1000).trim();
    if (!words) return { ...text('text is empty'), isError: true };
    const u = await understand(words, undefined, await englishOf(words));
    await withOp(code, (op) => say(op, { clientId: `mcp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, from: `${String(a.from || 'Agent').slice(0, 40)} via MCP (${who})`, role: 'responder', unitId: null, text: words, lang: 'en', gps: null, kind: 'report', fields: u.fields }));
    return text({ filed: true, understood: u.fields, note: 'Queued for an officer. Not dispatched.' });
  }
  return { ...text(`Unknown tool ${name}`), isError: true };
}

export async function POST(req: Request) {
  // header for most clients; ?key= for clients that only take a URL (ChatGPT connectors, xAI)
  const who = readKey(req.headers.get('authorization')) ?? readKey(new URL(req.url).searchParams.get('key'));
  const msg = await req.json().catch(() => null);
  if (!who) return err(msg?.id ?? null, -32001, 'Sign in to VoiceLink OS to connect.', 401, { 'www-authenticate': `Bearer resource_metadata="${origin(req)}/.well-known/oauth-protected-resource"` });
  if (!msg || msg.jsonrpc !== '2.0') return err(null, -32600, 'Invalid request', 400);
  if (msg.id === undefined) return new Response(null, { status: 202 }); // notification
  switch (msg.method) {
    case 'initialize':
      return ok(msg.id, { protocolVersion: msg.params?.protocolVersion ?? '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'voicelinkos', version: '0.1.0' } });
    case 'ping': return ok(msg.id, {});
    case 'tools/list': return ok(msg.id, { tools: TOOLS });
    case 'tools/call': return ok(msg.id, await call(msg.params?.name, msg.params?.arguments ?? {}, who));
    default: return err(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}

export const GET = () => new Response('VoiceLink OS MCP endpoint. POST JSON-RPC with Authorization: Bearer <VoiceLink OS key>.', { status: 405 });
