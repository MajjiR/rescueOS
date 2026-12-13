// Client for Fo, the Voice OS agent, over MCP (streamable HTTP). Server-side only.
// Fo can place real calls, so this is only ever reached from /api/fo after an
// officer's explicit approval. With no FO_MCP_URL it reports "not connected"
// and never pretends a call happened.

const URL_ = () => process.env.FO_MCP_URL?.trim();
export const foConfigured = () => Boolean(URL_());

type Rpc = { result?: { content?: { text?: string }[]; isError?: boolean }; error?: { message: string } };

async function rpc(method: string, params: unknown, session: { id?: string }, id?: number): Promise<Rpc | null> {
  const res = await fetch(URL_()!, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(process.env.FO_MCP_TOKEN ? { authorization: `Bearer ${process.env.FO_MCP_TOKEN}` } : {}),
      ...(session.id ? { 'mcp-session-id': session.id } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', method, params, ...(id ? { id } : {}) }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`Fo MCP answered ${res.status}`);
  session.id ??= res.headers.get('mcp-session-id') ?? undefined;
  if (!id) return null;
  const text = await res.text();
  const body = text.includes('data:') ? text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).pop()! : text;
  return JSON.parse(body) as Rpc;
}

const say = (r: Rpc | null) => {
  if (!r || r.error) throw new Error(r?.error?.message ?? 'No answer from Fo');
  return r.result?.content?.map((c) => c.text ?? '').join('\n') ?? '';
};

/** Ask Fo to do something and wait (up to ~2 minutes) for it to settle. */
export async function askFo(message: string): Promise<{ status: string; reply: string }> {
  if (!foConfigured()) throw new Error('Fo is not connected. Set FO_MCP_URL (and FO_MCP_TOKEN) to enable calls.');
  const s: { id?: string } = {};
  await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'voicelinkos-rescue', version: '0.1' } }, s, 1);
  await rpc('notifications/initialized', {}, s);
  let out = say(await rpc('tools/call', { name: 'ask_fo', arguments: { message, newConversation: true } }, s, 2));
  for (let n = 3; n < 6 && /"status"\s*:\s*"working"/.test(out); n++) {
    out = say(await rpc('tools/call', { name: 'get_fo_reply', arguments: { waitSeconds: 40 } }, s, n));
  }
  const failed = /"status"\s*:\s*"failed"/.test(out);
  const working = /"status"\s*:\s*"working"/.test(out);
  return { status: failed ? 'failed' : working ? 'working' : 'complete', reply: out };
}
