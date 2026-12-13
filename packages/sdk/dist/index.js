// @voicelinkos/sdk: a tiny client for VoiceLinkOS. It speaks the same MCP tools that
// Claude, ChatGPT, Gemini and Grok use, so an app and an agent see the same data.
export class VoiceLinkOS {
    url;
    key;
    f;
    n = 0;
    constructor(o) {
        if (!o?.apiKey)
            throw new Error('VoiceLinkOS: apiKey is required (sign in to the console to get one)');
        this.key = o.apiKey;
        this.url = (o.baseUrl ?? 'https://voiceos.trulx.in').replace(/\/$/, '') + '/api/mcp';
        this.f = o.fetch ?? ((input, init) => fetch(input, init)); // unbound fetch throws "Illegal invocation" in browsers
    }
    async rpc(method, params) {
        const res = await this.f(this.url, {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${this.key}` },
            body: JSON.stringify({ jsonrpc: '2.0', id: ++this.n, method, params }),
        });
        const j = await res.json();
        if (j.error)
            throw new Error(`VoiceLinkOS: ${j.error.message}`);
        return j.result;
    }
    async tool(name, args = {}) {
        const r = await this.rpc('tools/call', { name, arguments: args });
        const t = r.content.map((c) => c.text).join('\n');
        if (r.isError)
            throw new Error(`VoiceLinkOS: ${t}`);
        try {
            return JSON.parse(t);
        }
        catch {
            return t;
        }
    }
    /** The agent apps available on VoiceLinkOS. */
    apps() { return this.tool('list_apps'); }
    /** Live operations and their join codes. */
    operations() { return this.tool('list_operations'); }
    /** Open incidents of an operation, most urgent first. */
    incidents(code) { return this.tool('get_incidents', { code }); }
    /** File a field report. It is understood and queued for a person to approve. */
    report(code, text, from) { return this.tool('file_report', { code, text, from }); }
    /** The raw MCP tool list, for building your own agent. */
    tools() { return this.rpc('tools/list', {}); }
}
export default VoiceLinkOS;
