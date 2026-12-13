'use client';
// The signed-in VoiceLinkOS console: the agent OS apps, connecting an outside AI
// agent over MCP, and the SDK. The "test run" is real: it calls this server's
// MCP endpoint through @voicelinkos/sdk, exactly as an agent would.
import VoiceMark from '@/components/VoiceMark';
import { useEffect, useState } from 'react';
import { VoiceLinkOS } from '@voicelinkos/sdk';
import { APPS } from '@/lib/os/apps';
import AgentRun from './AgentRun';
import './console.css';

type Provider = { id: string; name: string; color: string; where: string; steps: string[]; code: (u: string, k: string) => string; urlKey?: boolean };

const PROVIDERS: Provider[] = [
  { id: 'claude', name: 'Claude', color: '#d97757', where: 'Claude Code, Claude Desktop, claude.ai',
    steps: ['Run this in a terminal to add VoiceLinkOS to Claude Code.', 'In Claude Desktop or claude.ai, add a custom connector with the same URL and header.', 'Ask Claude: "What are the open incidents in my VoiceLinkOS operation?"'],
    code: (u, k) => `claude mcp add --transport http voicelinkos ${u} \\\n  --header "Authorization: Bearer ${k}"` },
  { id: 'chatgpt', name: 'ChatGPT', color: '#10a37f', where: 'ChatGPT connectors (developer mode)', urlKey: true,
    steps: ['Settings → Apps & Connectors → Advanced → turn on Developer mode.', 'Create a connector and paste this URL. It must be public HTTPS, so deploy first or use a tunnel.', 'Choose No authentication: the key is in the URL.'],
    code: (u, k) => `${u}?key=${k}` },
  { id: 'gemini', name: 'Gemini', color: '#4c7bf4', where: 'Gemini CLI',
    steps: ['Add this to ~/.gemini/settings.json.', 'Restart the Gemini CLI and run /mcp to see the VoiceLinkOS tools.'],
    code: (u, k) => JSON.stringify({ mcpServers: { voicelinkos: { httpUrl: u, headers: { Authorization: `Bearer ${k}` } } } }, null, 2) },
  { id: 'grok', name: 'Grok', color: '#111111', where: 'xAI API, remote MCP tools', urlKey: true,
    steps: ['Pass VoiceLinkOS as a remote MCP tool in your xAI request.', 'The server must be reachable over public HTTPS. Check the xAI docs for the current field names.'],
    code: (u, k) => JSON.stringify({ tools: [{ type: 'mcp', server_label: 'voicelinkos', server_url: `${u}?key=${k}` }] }, null, 2) },
  { id: 'cursor', name: 'Cursor', color: '#6b6b6b', where: 'Cursor and other IDE agents',
    steps: ['Add this to .cursor/mcp.json in your project.', 'Open Cursor settings → MCP and enable voicelinkos.'],
    code: (u, k) => JSON.stringify({ mcpServers: { voicelinkos: { url: u, headers: { Authorization: `Bearer ${k}` } } } }, null, 2) },
  { id: 'any', name: 'Any MCP client', color: '#7c3aed', where: 'Streamable HTTP, JSON-RPC 2.0',
    steps: ['Point any MCP client at this URL with the bearer header.', 'Tools: list_apps, list_operations, get_incidents, file_report.'],
    code: (u, k) => `URL     ${u}\nHeader  Authorization: Bearer ${k}` },
];

function Copy({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return <button className="cs-copy" onClick={() => { navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1400); }}>{done ? 'Copied' : label}</button>;
}

export default function Console({ email, apiKey, origin }: { email: string; apiKey: string; origin: string }) {
  const mcp = `${origin}/api/mcp`;
  const [p, setP] = useState(PROVIDERS[0]);
  const [showKey, setShowKey] = useState(false);
  const [ops, setOps] = useState<number | null>(null);
  const [section, setSection] = useState('overview');
  const name = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  useEffect(() => { new VoiceLinkOS({ apiKey, baseUrl: origin }).operations().then((o) => setOps(o.length)).catch(() => setOps(null)); }, [apiKey, origin]);

  const go = (id: string) => { setSection(id); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const signOut = async () => { await fetch('/api/auth/logout', { method: 'POST' }); window.location.href = '/login'; };

  return (
    <div className="cs">
      <aside className="cs-nav">
        <a className="cs-logo" href="/"><VoiceMark size={20} />VoiceLinkOS</a>
        <nav>
          {[['overview', 'Overview'], ['apps', 'Agent OS apps'], ['connect', 'Connect an agent'], ['sdk', 'SDK']].map(([id, l]) => (
            <button key={id} className={section === id ? 'on' : ''} onClick={() => go(id)}>{l}</button>
          ))}
        </nav>
        <p className="cs-nav-h">Apps</p>
        <nav>
          {APPS.map((a) => <a key={a.slug} href={a.href} style={{ ['--ac' as string]: a.accent }}><i />{a.name}</a>)}
        </nav>
        <div className="cs-me">
          <span className="cs-av">{name[0]}</span>
          <div><b>{name}</b><small>{email}</small></div>
          <button onClick={signOut} title="Sign out">Sign out</button>
        </div>
      </aside>

      <main className="cs-main">
        <section id="overview" className="cs-hero">
          <div>
            <h1>Welcome back, {name.split(' ')[0]}</h1>
            <p>Connect an AI agent to your operations. It can read incidents and file reports; a person approves every action.</p>
          </div>
          <div className="cs-key">
            <small>Your VoiceLinkOS key</small>
            <code>{showKey ? apiKey : apiKey.slice(0, 8) + '•'.repeat(18) + apiKey.slice(-4)}</code>
            <div><button className="cs-copy" onClick={() => setShowKey(!showKey)}>{showKey ? 'Hide' : 'Show'}</button><Copy text={apiKey} /></div>
          </div>
        </section>

        <section className="cs-stats">
          <div><b>{APPS.length}</b><span>Agent OS apps</span></div>
          <div><b>{ops ?? '–'}</b><span>Live operations</span></div>
          <div><b>4</b><span>MCP tools</span></div>
          <div><b>{PROVIDERS.length - 1}+</b><span>Agents supported</span></div>
        </section>

        <section id="apps" className="cs-sec">
          <h2>Agent OS apps</h2>
          <div className="cs-apps">
            {APPS.map((a) => (
              <a key={a.slug} href={a.href} className="cs-app" style={{ ['--ac' as string]: a.accent }}>
                <span className="cs-tile">{a.name[0]}</span>
                <div><h3>{a.name}</h3><p>{a.tagline}</p></div>
                <em className={a.status}>{a.status === 'live' ? 'Live' : 'Prototype'}</em>
              </a>
            ))}
          </div>
        </section>

        <section id="connect" className="cs-sec">
          <h2>Connect an agent</h2>
          <div className="cs-connect">
            <div className="cs-prov">
              {PROVIDERS.map((x) => (
                <button key={x.id} className={x.id === p.id ? 'on' : ''} onClick={() => setP(x)} style={{ ['--c' as string]: x.color }}>
                  <span className="cs-pl">{x.name[0]}</span>
                  <span><b>{x.name}</b><small>{x.where}</small></span>
                </button>
              ))}
            </div>
            <div className="cs-how">
              <h3>Connect {p.name}</h3>
              <ol>{p.steps.map((s) => <li key={s}>{s}</li>)}</ol>
              <div className="cs-code"><pre>{p.code(mcp, apiKey)}</pre><Copy text={p.code(mcp, apiKey)} /></div>
              {p.urlKey && <p className="cs-warn">This URL contains your key. Treat it like a password.</p>}
            </div>
            <AgentRun apiKey={apiKey} origin={origin} agent={p.name} />
          </div>
        </section>

        <section id="sdk" className="cs-sec">
          <h2>Build with the SDK</h2>
          <div className="cs-sdk">
            <div className="cs-code"><pre>npm install @voicelinkos/sdk</pre><Copy text="npm install @voicelinkos/sdk" /></div>
            <div className="cs-code"><pre>{`import { VoiceLinkOS } from '@voicelinkos/sdk';

const vos = new VoiceLinkOS({ apiKey: process.env.VOICELINKOS_KEY, baseUrl: '${origin}' });

const [op] = await vos.operations();
await vos.report(op.code, 'Six people trapped at Singh Nagar, one critical', 'Team Two');
console.log(await vos.incidents(op.code));`}</pre></div>
            <p className="cs-muted">The SDK is open source (MIT). It calls the same MCP tools as the agents above, so your app and your agents always see the same data.</p>
          </div>
        </section>
      </main>
    </div>
  );
}
