'use client';
// The signed-in VoiceLink OS console: the agent OS apps, connecting an outside AI
// agent over MCP, and the SDK. The "test run" is real: it calls this server's
// MCP endpoint through @voicelinkos/sdk, exactly as an agent would.
import VoiceMark from '@/components/VoiceMark';
import { useEffect, useState } from 'react';
import { VoiceLinkOS } from '@voicelinkos/sdk';
import { APPS } from '@/lib/os/apps';
import AgentRun from './AgentRun';
import CreateAgent, { type MyAgent } from './CreateAgent';
import { Icon } from './Icons';
import './console.css';

type Provider = { id: string; name: string; color: string; logo?: string; where: string; steps: string[]; code: (u: string, k: string) => string; urlKey?: boolean };

const PROVIDERS: Provider[] = [
  { id: 'claude', logo: 'claude', name: 'Claude', color: '#d97757', where: 'Claude Code, Claude Desktop, claude.ai',
    steps: ['Run this in a terminal to add VoiceLink OS to Claude Code.', 'In Claude Desktop or claude.ai, add a custom connector with the same URL and header.', 'Ask Claude: "What are the open incidents in my VoiceLink OS operation?"'],
    code: (u, k) => `claude mcp add --transport http voicelinkos ${u} \\\n  --header "Authorization: Bearer ${k}"` },
  { id: 'chatgpt', name: 'ChatGPT', color: '#10a37f', where: 'ChatGPT connectors (developer mode)', urlKey: true,
    steps: ['Settings → Apps & Connectors → Advanced → turn on Developer mode.', 'Create a connector and paste this URL. It must be public HTTPS, so deploy first or use a tunnel.', 'Choose No authentication: the key is in the URL.'],
    code: (u, k) => `${u}?key=${k}` },
  { id: 'gemini', logo: 'googlegemini', name: 'Gemini', color: '#4c7bf4', where: 'Gemini CLI',
    steps: ['Add this to ~/.gemini/settings.json.', 'Restart the Gemini CLI and run /mcp to see the VoiceLink OS tools.'],
    code: (u, k) => JSON.stringify({ mcpServers: { voicelinkos: { httpUrl: u, headers: { Authorization: `Bearer ${k}` } } } }, null, 2) },
  { id: 'grok', logo: 'x', name: 'Grok', color: '#111111', where: 'xAI API, remote MCP tools', urlKey: true,
    steps: ['Pass VoiceLink OS as a remote MCP tool in your xAI request.', 'The server must be reachable over public HTTPS. Check the xAI docs for the current field names.'],
    code: (u, k) => JSON.stringify({ tools: [{ type: 'mcp', server_label: 'voicelinkos', server_url: `${u}?key=${k}` }] }, null, 2) },
  { id: 'cursor', logo: 'cursor', name: 'Cursor', color: '#6b6b6b', where: 'Cursor and other IDE agents',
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

  const [mine, setMine] = useState<MyAgent[]>([]);
  useEffect(() => { try { setMine(JSON.parse(localStorage.getItem('vos_agents') ?? '[]')); } catch {} const h = location.hash.slice(1); if (h) setSection(h); }, []);
  const go = (id: string) => { setSection(id); history.replaceState(null, '', '#' + id); window.scrollTo({ top: 0 }); };
  const saveAgent = (a: MyAgent) => { const next = [a, ...mine.filter((m) => m.id !== a.id)]; setMine(next); localStorage.setItem('vos_agents', JSON.stringify(next)); };
  const TITLES: Record<string, [string, string]> = {
    overview: ['Overview', 'Your key, your apps and your agents at a glance.'],
    apps: ['Agent OS apps', 'Ready-made voice operating systems. Open one to see it run.'],
    create: ['Create your own agent', 'Describe the team, how they talk and what the agent may do. A person approves every action.'],
    connect: ['Connect an agent', 'Plug Claude, ChatGPT, Gemini, Grok or any MCP client into VoiceLink OS.'],
    sdk: ['SDK', 'Build your own app on VoiceLink OS with the open-source SDK.'],
  };
  const signOut = async () => { await fetch('/api/auth/logout', { method: 'POST' }); window.location.href = '/login'; };

  return (
    <div className="cs">
      <aside className="cs-nav">
        <a className="cs-logo" href="/"><VoiceMark size={20} />VoiceLink OS</a>
        <p className="cs-nav-h">Workspace</p>
        <nav>
          {[['overview', 'Overview'], ['apps', 'Agent OS apps'], ['create', 'Create your agent'], ['connect', 'Connect an agent'], ['sdk', 'SDK']].map(([id, l]) => (
            <button key={id} className={section === id ? 'on' : ''} onClick={() => go(id)}><Icon name={id} />{l}</button>
          ))}
        </nav>
        <p className="cs-nav-h">Apps</p>
        <nav>
          {APPS.map((a) => <a key={a.slug} href={a.href} style={{ ['--ac' as string]: a.accent }}><span className="cs-ni"><Icon name={a.slug} size={15} /></span>{a.name}{a.status === 'live' ? <em>Live</em> : <em className="soon">Coming soon</em>}</a>)}
        </nav>
        <p className="cs-nav-h">Your agents</p>
        <nav>
          {mine.map((m) => <button key={m.id} className={section === 'create' ? '' : ''} onClick={() => go('create')} style={{ ['--ac' as string]: m.color }}><span className="cs-ni"><Icon name="agent" size={15} /></span>{m.name}</button>)}
          <button className="cs-new" onClick={() => go('create')}><span className="cs-ni"><Icon name="create" size={15} /></span>New agent</button>
        </nav>
        <div className="cs-me">
          <span className="cs-av">{name[0]}</span>
          <div><b>{name}</b><small>{email}</small></div>
          <button onClick={signOut} title="Sign out">Sign out</button>
        </div>
      </aside>

      <main className="cs-main">
        <header className="cs-top"><div><h1>{TITLES[section]?.[0]}</h1><p>{TITLES[section]?.[1]}</p></div></header>
        {section === 'overview' && <>
        <section id="overview" className="cs-hero">
          <div>
            <h1>Welcome back, {name.split(' ')[0]}</h1>
            <p>Connect an AI agent to your operations. It can read incidents and file reports; a person approves every action.</p>
          </div>
          <div className="cs-key">
            <small>Your VoiceLink OS key</small>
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

        <section className="cs-sec"><h2>Your agents</h2>
          <div className="cs-apps">
            {mine.map((m) => <button key={m.id} className="cs-app" onClick={() => go('create')} style={{ ['--ac' as string]: m.color }}><span className="cs-tile"><Icon name="agent" /></span><div><h3>{m.name}</h3><p>{m.who}</p></div><em>Draft</em></button>)}
            <button className="cs-app cs-app-new" onClick={() => go('create')}><span className="cs-tile"><Icon name="create" /></span><div><h3>Create your own agent</h3><p>For any team that talks on radios or phones</p></div></button>
          </div>
        </section>
        <section className="cs-sec"><h2>Works with</h2>
          <div className="cs-logos">{[['Claude', 'claude'], ['Gemini', 'googlegemini'], ['Grok', 'x'], ['Cursor', 'cursor'], ['Perplexity', 'perplexity'], ['Mistral', 'mistralai'], ['Llama', 'meta'], ['Ollama', 'ollama'], ['WhatsApp', 'whatsapp'], ['Telegram', 'telegram']].map(([n, l]) => <span key={n}><img src={`/logos/${l}.svg`} alt="" width={18} height={18} />{n}</span>)}</div>
        </section>
        </>}

        {section === 'apps' && <section id="apps" className="cs-sec cs-first">
          <div className="cs-apps">
            {APPS.map((a) => (
              <a key={a.slug} href={a.href} className="cs-app" style={{ ['--ac' as string]: a.accent }}>
                <span className="cs-tile"><Icon name={a.slug} size={22} /></span>
                <div><h3>{a.name}</h3><p>{a.tagline}</p></div>
                <em className={a.status}>{a.status === 'live' ? 'Live' : 'Coming soon'}</em>
              </a>
            ))}
          </div>
        </section>}

        {section === 'create' && <CreateAgent onSave={saveAgent} apiKey={apiKey} origin={origin} />}

        {section === 'connect' && <section id="connect" className="cs-sec cs-first">
          <div className="cs-connect">
            <div className="cs-prov">
              {PROVIDERS.map((x) => (
                <button key={x.id} className={x.id === p.id ? 'on' : ''} onClick={() => setP(x)} style={{ ['--c' as string]: x.color }}>
                  <span className="cs-pl">{x.logo ? <img src={`/logos/${x.logo}.svg`} alt="" width={20} height={20} /> : x.id === 'any' ? <VoiceMark size={11} /> : <b>{x.id === 'chatgpt' ? 'GPT' : x.name[0]}</b>}</span>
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
        </section>}

        {section === 'sdk' && <section id="sdk" className="cs-sec cs-first">
          <div className="cs-sdk">
            <div className="cs-code"><pre>npm install @voicelinkos/sdk</pre><Copy text="npm install @voicelinkos/sdk" /></div>
            <div className="cs-code"><pre>{`import { VoiceLinkOS } from '@voicelinkos/sdk';

const vos = new VoiceLinkOS({ apiKey: process.env.VOICELINKOS_KEY, baseUrl: '${origin}' });

const [op] = await vos.operations();
await vos.report(op.code, 'Six people trapped at Singh Nagar, one critical', 'Team Two');
console.log(await vos.incidents(op.code));`}</pre></div>
            <p className="cs-muted">The SDK is open source (MIT). It calls the same MCP tools as the agents above, so your app and your agents always see the same data.</p>
          </div>
        </section>}
      </main>
    </div>
  );
}
