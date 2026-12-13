'use client';
// Actions: what the dashboard can do outside itself, such as calling people or updating a sheet.
// DEMO ONLY. Nothing here calls, sends or connects; a run shows what would go out, filled
// from this operation. Choices are kept in this browser.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { placeName } from '@/lib/place';
import type { Incident, Snapshot } from '@/lib/types';
import './actions.css';

type Via = 'phone' | 'sheets' | 'notion' | 'claude' | 'chatgpt';
type When = 'asked' | 'emergency' | 'silent' | 'resolved';
type Action = { id: string; name: string; via: Via; to: string[]; when: When; on: boolean };

const VIA: Record<Via, { name: string; does: string; about: string; mark: string; logo?: string; to: string[]; pick: string }> = {
  phone: { name: 'Phone calls', does: 'Call people', about: 'Calls people and reads out what happened', mark: 'Ph', to: ['Duty officer', 'Ambulance desk', 'Fire control room', 'Security lead'], pick: 'Who to call' },
  sheets: { name: 'Google Sheets', does: 'Update a Google Sheet', about: 'Keeps one row per task in a sheet', mark: 'Sh', to: ['Operation log', 'Shift handover'], pick: 'Which sheet' },
  notion: { name: 'Notion', does: 'Update a Notion page', about: 'Keeps a live page of the operation', mark: 'N', to: ['Operations dashboard', 'Incident notes'], pick: 'Which page' },
  claude: { name: 'Claude', does: 'Ask Claude', about: 'Claude reads the operation over MCP', mark: 'C', logo: '/logos/claude.svg', to: ['Brief me on what is open', 'Draft a message to the public'], pick: 'What to ask' },
  chatgpt: { name: 'ChatGPT', does: 'Ask ChatGPT', about: 'ChatGPT reads the operation over MCP', mark: 'GPT', to: ['Brief me on what is open', 'Draft a message to the public'], pick: 'What to ask' },
};
const VIAS = Object.keys(VIA) as Via[];
const WHEN: Record<When, string> = { asked: 'Only when I press Run', emergency: 'When an emergency comes in', silent: 'When a team goes silent', resolved: 'When a task is resolved' };

const START: { actions: Action[]; linked: Via[] } = {
  actions: [
    { id: 'a1', name: 'Call the emergency contacts', via: 'phone', to: ['Duty officer', 'Ambulance desk'], when: 'emergency', on: true },
    { id: 'a2', name: 'Update the operation log', via: 'sheets', to: ['Operation log'], when: 'resolved', on: true },
    { id: 'a3', name: 'Refresh the operations page', via: 'notion', to: ['Operations dashboard'], when: 'asked', on: true },
    { id: 'a4', name: 'Get a briefing from Claude', via: 'claude', to: ['Brief me on what is open'], when: 'asked', on: true },
  ],
  linked: ['phone', 'sheets', 'claude'],
};
const KEY = 'voicelink-actions-demo';

function saved(): typeof START {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as typeof START | null;
    if (s && Array.isArray(s.linked) && Array.isArray(s.actions) && s.actions.every((a) => VIA[a.via] && WHEN[a.when] && Array.isArray(a.to))) return s;
  } catch {
    // nothing usable was kept
  }
  return START;
}

function Mark({ via }: { via: Via }) {
  const v = VIA[via];
  // eslint-disable-next-line @next/next/no-img-element
  return <span className={`ax-mark ${via}`} aria-hidden="true">{v.logo ? <img src={v.logo} alt="" width={20} height={20} /> : v.mark}</span>;
}

/** What would go out, in the words and rows of this operation. */
function Preview({ action, snap }: { action: Action; snap: Snapshot }) {
  const tasks = snap.incidents.filter((i) => !i.dupOf);
  const open = tasks.filter((i) => i.status === 'open');
  const top = open[0];
  const line = (i: Incident) => `${i.title}, ${placeName(i)}`;

  if (action.via === 'phone')
    return (
      <>
        <ul className="ax-calls">{action.to.map((p) => <li key={p}><b>{p}</b><small>Would be called</small></li>)}</ul>
        <h4>They would hear</h4>
        <blockquote>This is VoiceLink, for {snap.name}. {top ? `${line(top)}. Priority ${top.priority}. ` : 'There are no open tasks. '}{open.length > 1 ? `${open.length - 1} more open. ` : ''}Press 1 to accept, or 2 to pass it on.</blockquote>
      </>
    );
  if (action.via === 'sheets' || action.via === 'notion')
    return tasks.length ? (
      <div className="ax-table">
        <table>
          <thead><tr><th>Task</th><th>Place</th><th>Priority</th><th>Status</th></tr></thead>
          <tbody>{tasks.slice(0, 6).map((i) => <tr key={i.id}><td>{i.title}</td><td>{placeName(i)}</td><td>P{i.priority}</td><td>{i.status === 'open' ? 'Open' : 'Resolved'}</td></tr>)}</tbody>
        </table>
        {tasks.length > 6 && <small>And {tasks.length - 6} more rows.</small>}
      </div>
    ) : <p>No rows yet. Each task becomes a row as soon as somebody asks for something on the radio.</p>;
  return (
    <>
      <h4>{VIA[action.via].name} would be asked</h4>
      <blockquote>{action.to[0]}</blockquote>
      <h4>And could read</h4>
      <ul className="ax-reads">
        <li>{open.length} open and {tasks.length - open.length} resolved tasks</li>
        <li>{snap.units.length} teams and where they are</li>
        <li>{snap.messages.length} messages</li>
      </ul>
    </>
  );
}

function NewAction({ add, cancel }: { add: (a: Action) => void; cancel: () => void }) {
  const [via, setVia] = useState<Via>('phone');
  const [to, setTo] = useState<string[]>([VIA.phone.to[0]]);
  const [when, setWhen] = useState<When>('asked');
  const [name, setName] = useState('');
  const many = via === 'phone';
  const choose = (t: string) => setTo(!many ? [t] : to.includes(t) ? to.filter((x) => x !== t) : [...to, t]);
  return (
    <form className="ax-new" onSubmit={(e) => { e.preventDefault(); if (to.length) add({ id: `a${Date.now()}`, name: name.trim() || `${VIA[via].does}: ${to.join(', ')}`, via, to, when, on: true }); }}>
      <label>Do this
        <select autoFocus value={via} onChange={(e) => { const v = e.target.value as Via; setVia(v); setTo([VIA[v].to[0]]); }}>{VIAS.map((v) => <option key={v} value={v}>{VIA[v].does}</option>)}</select>
      </label>
      <fieldset>
        <legend>{VIA[via].pick}</legend>
        {VIA[via].to.map((t) => <label key={t}><input type={many ? 'checkbox' : 'radio'} name="to" checked={to.includes(t)} onChange={() => choose(t)} />{t}</label>)}
      </fieldset>
      <label>When
        <select value={when} onChange={(e) => setWhen(e.target.value as When)}>{(Object.keys(WHEN) as When[]).map((w) => <option key={w} value={w}>{WHEN[w]}</option>)}</select>
      </label>
      <label>Name, if you want one
        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={`${VIA[via].does}: ${to.join(', ')}`} />
      </label>
      <div className="ax-row">
        <button className="pbtn dark small" disabled={!to.length}>Add action</button>
        <button type="button" className="pbtn soft small" onClick={cancel}>Cancel</button>
      </div>
    </form>
  );
}

export default function Actions({ snap, close }: { snap: Snapshot; close: () => void }) {
  const [{ actions, linked }, setState] = useState(saved); // opened by a click, so always in a browser
  const [shown, setShown] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ actions, linked })); } catch { /* private window: kept until it closes */ }
  }, [actions, linked]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.body.classList.add('ax-open');
    window.addEventListener('keydown', key);
    return () => { document.body.classList.remove('ax-open'); window.removeEventListener('keydown', key); };
  }, [close]);

  const change = (id: string, patch: Partial<Action>) => setState((s) => ({ ...s, actions: s.actions.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
  const link = (via: Via) => setState((s) => ({ ...s, linked: s.linked.includes(via) ? s.linked.filter((v) => v !== via) : [...s.linked, via] }));

  return createPortal(
    <div className="ax-back" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="ax" role="dialog" aria-modal="true" aria-labelledby="ax-title">
        <header>
          <h2 id="ax-title">Actions</h2>
          <span className="ax-demo">Demo: nothing is really called, sent or connected</span>
          <button className="pbtn soft small" autoFocus onClick={close}>Close</button>
        </header>
        <div className="ax-body">
          <section>
            <div className="ax-h">
              <h3>What it does for you</h3>
              {!adding && <button className="pbtn dark small" onClick={() => setAdding(true)}>Add an action</button>}
            </div>
            {adding && <NewAction cancel={() => setAdding(false)} add={(a) => { setState((s) => ({ ...s, actions: [a, ...s.actions] })); setAdding(false); }} />}
            {!actions.length && !adding && <p className="ax-none">No actions yet. Add one to call people or update a sheet from here.</p>}
            <ul className="ax-list">
              {actions.map((a) => {
                const ready = linked.includes(a.via);
                return (
                  <li key={a.id} className={a.on ? '' : 'off'}>
                    <div className="ax-row">
                      <Mark via={a.via} />
                      <div className="ax-what">
                        <b>{a.name}</b>
                        <small>{VIA[a.via].name}: {a.to.join(', ')}</small>
                        <small>{a.on ? WHEN[a.when] : 'Switched off'}</small>
                      </div>
                      <label className="ax-switch"><input type="checkbox" role="switch" checked={a.on} onChange={() => { change(a.id, { on: !a.on }); if (shown === a.id) setShown(null); }} aria-label={`${a.name}: on or off`} /><i /></label>
                      {ready
                        ? <button className="pbtn soft small" disabled={!a.on} aria-expanded={shown === a.id} onClick={() => setShown(shown === a.id ? null : a.id)}>{shown === a.id ? 'Hide' : 'Run'}</button>
                        : <button className="pbtn soft small" onClick={() => link(a.via)}>Connect</button>}
                    </div>
                    {shown === a.id && ready && (
                      <div className="ax-run" role="status">
                        <p><b>Demo run.</b> This is what would go out now.</p>
                        <Preview action={a} snap={snap} />
                        <button className="ax-remove" onClick={() => { setState((s) => ({ ...s, actions: s.actions.filter((x) => x.id !== a.id) })); setShown(null); }}>Remove this action</button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
          <section>
            <div className="ax-h"><h3>Connections</h3></div>
            <ul className="ax-list">
              {VIAS.map((v) => {
                const on = linked.includes(v);
                return (
                  <li key={v}>
                    <div className="ax-row">
                      <Mark via={v} />
                      <div className="ax-what"><b>{VIA[v].name}</b><small>{VIA[v].about}</small>{on && <small className="ax-on">Connected (demo)</small>}</div>
                      <button className="pbtn soft small" aria-label={`${on ? 'Disconnect' : 'Connect'} ${VIA[v].name}`} onClick={() => link(v)}>{on ? 'Disconnect' : 'Connect'}</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
