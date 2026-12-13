// @voicelinkos/sdk: a tiny client for VoiceLinkOS. It speaks the same MCP tools that
// Claude, ChatGPT, Gemini and Grok use, so an app and an agent see the same data.

export type VoiceLinkOSOptions = { apiKey: string; baseUrl?: string; fetch?: typeof fetch };
export type Incident = { id: string; priority: string; place: string | null; people: number | null; critical: number | null; needs: string[]; blocked: string[] };

export class VoiceLinkOS {
  private url: string;
  private key: string;
  private f: typeof fetch;
  private n = 0;

  constructor(o: VoiceLinkOSOptions) {
    if (!o?.apiKey) throw new Error('VoiceLinkOS: apiKey is required (sign in to the console to get one)');
    this.key = o.apiKey;
    this.url = (o.baseUrl ?? 'https://voiceos.trulx.in').replace(/\/$/, '') + '/api/mcp';
    this.f = o.fetch ?? ((input, init) => fetch(input, init)); // unbound fetch throws "Illegal invocation" in browsers
  }

  private async rpc<T>(method: string, params: unknown): Promise<T> {
    const res = await this.f(this.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.key}` },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++this.n, method, params }),
    });
    const j = await res.json();
    if (j.error) throw new Error(`VoiceLinkOS: ${j.error.message}`);
    return j.result as T;
  }

  private async tool<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    const r = await this.rpc<{ content: { text: string }[]; isError?: boolean }>('tools/call', { name, arguments: args });
    const t = r.content.map((c) => c.text).join('\n');
    if (r.isError) throw new Error(`VoiceLinkOS: ${t}`);
    try { return JSON.parse(t) as T; } catch { return t as T; }
  }

  /** The agent apps available on VoiceLinkOS. */
  apps() { return this.tool<{ slug: string; name: string; tagline: string; status: string }[]>('list_apps'); }
  /** Live operations and their join codes. */
  operations() { return this.tool<{ code: string; name: string; incidents: number; reports: number }[]>('list_operations'); }
  /** Open incidents of an operation, most urgent first. */
  incidents(code: string) { return this.tool<Incident[]>('get_incidents', { code }); }
  /** File a field report. It is understood and queued for a person to approve. */
  report(code: string, text: string, from?: string) { return this.tool<{ filed: boolean; understood: unknown }>('file_report', { code, text, from }); }
  /** The raw MCP tool list, for building your own agent. */
  tools() { return this.rpc<{ tools: { name: string; description: string }[] }>('tools/list', {}); }
}

export default VoiceLinkOS;
