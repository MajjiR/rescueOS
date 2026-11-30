'use client';
// Command centre: start a rescue operation, then watch and direct it.
import { useEffect, useRef, useState } from 'react';
import OpMap, { UNIT_ICON } from '@/components/OpMap';
import { useOp } from '@/lib/client';
import { needText } from '@/lib/phrases';
import { SCENARIOS } from '@/lib/scenarios';
import { listen, sttSupported, type Listening } from '@/lib/speech';
import type { Incident, Message, Need, OpSummary, Report, ScenarioId, Snapshot, Unit, UnitKind } from '@/lib/types';

const SCENARIO_TAG: Record<ScenarioId, string> = { cyclone: 'Cyclone', flood: 'Flood', earthquake: 'Earthquake', fire: 'Fire', pandemic: 'Pandemic' };
const UNIT_KIND: Record<UnitKind, string> = { team: 'Team', boat: 'Boat', ambulance: 'Ambulance', airlift: 'Helicopter', fire: 'Fire engine', supply: 'Supplies' };

const ago = (t: number, now: number) => {
  const s = Math.max(0, Math.round((now - t) / 1000));
  return s < 5 ? 'now' : s < 60 ? `${s}s ago` : `${Math.round(s / 60)} min ago`;
};

export default function CommandCentre() {
  const [code, setCode] = useState<string | null>(null);

  useEffect(() => {
    setCode(new URLSearchParams(window.location.search).get('op')?.toUpperCase() ?? null);
  }, []);

  const open = (next: string | null) => {
    setCode(next);
    window.history.replaceState(null, '', next ? `/?op=${next}` : '/');
  };

  return code ? <Operation code={code} leave={() => open(null)} /> : <Landing open={open} />;
}

// ---------- start screen ----------

function Landing({ open }: { open: (code: string) => void }) {
  const [ops, setOps] = useState<OpSummary[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const load = () => fetch('/api/ops', { cache: 'no-store' }).then((r) => r.json()).then(setOps).catch(() => {});
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, []);

  const start = async (scenarioId: ScenarioId, simulate: boolean) => {
    setBusy(true);
    try {
      const res = await fetch('/api/ops', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ scenarioId, simulate }) });
      const { code } = await res.json();
      if (code) open(code);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="dash landing">
      <header className="hero">
        <div className="brand big">Rescue<span>OS</span></div>
        <h1>Every phone becomes a rescue walkie-talkie with group intelligence.</h1>
        <p>
          Responders and trapped residents speak in Telugu, Hindi or English. Each thing they say arrives here with
          their position, already sorted into people, needs and blocked routes. You see one live picture and dispatch from it.
        </p>
        <ModeNote />
      </header>

      <h2>Start a rescue operation</h2>
      <p className="sub">
        <b>Play simulation</b> runs a scripted operation so you can watch the whole flow without a team.
        <b> Start live</b> opens an empty operation for real phones to join with a code.
      </p>
      <div className="scenarios">
        {SCENARIOS.map((s) => (
          <article key={s.id} className="scenario">
            <span className={`stag ${s.id}`}>{SCENARIO_TAG[s.id]}</span>
            <h3>{s.title}</h3>
            <small>{s.where}</small>
            <p>{s.brief}</p>
            <div className="row">
              <button className="btn primary" disabled={busy} onClick={() => start(s.id, true)}>Play simulation</button>
              <button className="btn" disabled={busy} onClick={() => start(s.id, false)}>Start live</button>
            </div>
          </article>
        ))}
      </div>

      {ops.length > 0 && (
        <>
          <h2>Running operations</h2>
          <div className="oplist">
            {ops.map((o) => (
              <button key={o.code} className="oprow" onClick={() => open(o.code)}>
                <span className="code">{o.code}</span>
                <span className={`stag ${o.scenarioId}`}>{SCENARIO_TAG[o.scenarioId]}</span>
                <span className="grow">{o.name}</span>
                <small>{o.incidents} incidents · {o.reports} reports{o.simulated ? ' · simulation' : ''}</small>
              </button>
            ))}
          </div>
        </>
      )}

      <h2>How it works</h2>
      <ol className="steps">
        <li><b>Start an operation.</b> You get a 4-character code.</li>
        <li><b>Everyone joins with the code</b> on their phone at <code>/m</code>: responders, and residents who need help.</li>
        <li><b>They speak.</b> Hold to talk, hands-free live mode, or tap it in by hand. The phone reads back what it understood before sending.</li>
        <li><b>You see it here</b> on the map and in the queue, with duplicates grouped, and dispatch a team, boat, ambulance or helicopter.</li>
        <li><b>The unit hears the task</b> and replies received, on the way, reached, done.</li>
      </ol>
    </main>
  );
}

function ModeNote() {
  return (
    <p className="mode">
      <b>Fallback mode.</b> Wispr Flow and AI understanding are not connected in this build (no key set).
      Speech uses the phone&apos;s built-in recognition; understanding uses keyword rules for three languages.
    </p>
  );
}

// ---------- one operation ----------

function Operation({ code, leave }: { code: string; leave: () => void }) {
  const { snap, status, act } = useOp(code, 1200);
  const [now, setNow] = useState(0);
  useEffect(() => setNow(Date.now()), [snap]);

  if (status === 'missing')
    return (
      <main className="dash">
        <p className="empty">No rescue operation with code <b>{code}</b>. The server may have restarted.</p>
        <button className="btn" onClick={leave}>← All operations</button>
      </main>
    );
  if (!snap) return <main className="dash"><p className="empty">Connecting…</p></main>;

  const queue = snap.incidents.filter((i) => i.status === 'open' && !i.dupOf);
  const resolved = snap.incidents.filter((i) => i.status === 'resolved');
  const c = snap.counters;
  const totals = Object.entries(snap.totals) as [Need, { qty: number; places: number }][];
  const sim = snap.sim;
  // where phones should go: this address, or in development the computer's Wi-Fi address
  const local = typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
  const phoneUrl =
    (local && process.env.NODE_ENV === 'development' && snap.phoneUrls[0]) ||
    (typeof window !== 'undefined' ? `${window.location.origin}/m?code=${snap.code}` : '');

  return (
    <main className="dash">
      <header className="top">
        <button className="btn small" onClick={leave}>← Operations</button>
        <div className="brand">Rescue<span>OS</span></div>
        <span className={`stag ${snap.scenarioId}`}>{SCENARIO_TAG[snap.scenarioId]}</span>
        <div className="opname">{snap.name}</div>
        {status === 'offline' && <span className="offline">Server unreachable</span>}
        <div className="grow" />
        <div className="join">
          Join code <span className="code">{snap.code}</span>
          <a href={`/m?code=${snap.code}`} target="_blank">{phoneUrl}</a>
        </div>
      </header>

      <div className="simbar">
        {sim ? (
          <>
            <span className="tag sim">SIMULATION</span>
            <span>
              {sim.done ? 'Finished' : sim.running ? 'Playing' : 'Paused'} · step {sim.step} of {sim.steps}
            </span>
            <progress max={sim.steps} value={sim.step} />
            {!sim.done && (
              <button className="btn small" onClick={() => act({ type: 'sim', running: !sim.running })}>{sim.running ? 'Pause' : 'Play'}</button>
            )}
            {[1, 2, 4].map((x) => (
              <button key={x} className={`btn small ${sim.speed === x ? 'on' : ''}`} onClick={() => act({ type: 'sim', speed: x })}>{x}×</button>
            ))}
            <button className="btn small" onClick={() => act({ type: 'sim', restart: true })}>Restart</button>
            <small>Scripted voices. Extraction, grouping and dispatch are the real code. You can also dispatch and merge yourself.</small>
          </>
        ) : (
          <>
            <span className="tag live">LIVE</span>
            <span>Waiting for phones to join with code <b>{snap.code}</b>. {snap.members.length} connected.</span>
            <div className="grow" />
            <button className="btn small" onClick={() => act({ type: 'sim' })}>Play the scripted scenario here</button>
          </>
        )}
      </div>

      <section className="counters">
        <Counter n={c.critical} label="Critical" tone="p1" />
        <Counter n={c.people} label="People" />
        <Counter n={c.families} label="Families" />
        <Counter n={c.medical} label="Medical" />
        <Counter n={c.food} label="Food" />
        <Counter n={c.water} label="Water" />
        <Counter n={c.blocked} label="Blocked routes" tone="p2" />
        <Counter n={c.unchecked} label="Unchecked areas" />
        <Counter n={c.resolved} label="Resolved" tone="ok" />
      </section>

      {totals.length > 0 && (
        <div className="totals">
          <b>Still needed</b>
          {totals.map(([n, t]) => (
            <span key={n} className="chip need">
              {needText(n, t.qty || undefined, 'en')} <small>{t.places} {t.places > 1 ? 'places' : 'place'}</small>
            </span>
          ))}
        </div>
      )}

      <div className="cols">
        <section className="queue">
          <h2>Incidents <small>{queue.length} open · {snap.reports.length} reports</small></h2>
          {queue.length === 0 && <p className="empty">No open incidents. Reports appear here as people speak.</p>}
          {queue.map((inc) => <IncidentCard key={inc.id} inc={inc} snap={snap} now={now} act={act} />)}
          {resolved.length > 0 && (
            <details className="resolved">
              <summary>Resolved ({resolved.length})</summary>
              {resolved.map((inc) => (
                <div key={inc.id} className="res-row">{inc.fields.landmark ?? 'GPS position'} <small>{inc.reportIds.length} reports kept</small></div>
              ))}
            </details>
          )}
        </section>

        <section className="side">
          <h2>Map <small>{snap.center.lat.toFixed(3)}, {snap.center.lng.toFixed(3)}</small></h2>
          <OpMap snap={snap} />
          <div className="legend">
            <span><i className="dot p1" />P1</span><span><i className="dot p2" />P2</span><span><i className="dot p3" />P3</span><span><i className="dot p4" />P4</span>
            <span><i className="dot blockedx" />Blocked route</span><span><i className="dot person" />Responder</span><span><i className="dot victim" />Resident</span><span><i className="sq" />Unit</span>
          </div>

          <h2>Units</h2>
          <div className="units">
            {snap.units.map((u) => {
              const d = snap.dispatches.filter((x) => x.unitId === u.id && x.status !== 'done').pop();
              const inc = d && snap.incidents.find((i) => i.id === d.incidentId);
              return (
                <div key={u.id} className="unit">
                  <span className="u-icon">{UNIT_ICON[u.kind]}</span>
                  <span className="u-name"><b>{u.name}</b><small>{UNIT_KIND[u.kind]}</small></span>
                  <span className={`status s-${u.status.replace(/ /g, '-')}`}>{u.status}</span>
                  {inc && <small>→ {inc.fields.landmark ?? 'GPS position'}</small>}
                </div>
              );
            })}
          </div>

          <Channel snap={snap} now={now} act={act} />
        </section>
      </div>
    </main>
  );
}

function Counter({ n, label, tone }: { n: number; label: string; tone?: string }) {
  return (
    <div className={`counter ${n > 0 && tone ? tone : ''}`}>
      <div className="n">{n}</div>
      <div className="l">{label}</div>
    </div>
  );
}

const ROLE_NAME = { responder: 'Responder', victim: 'Resident', officer: 'Command', system: 'System' } as const;

function ReportLine({ r, now }: { r: Report; now: number }) {
  return (
    <li>
      <span className="lang">{r.lang}</span>
      <span>
        <b>{r.from}</b> <span className={`role ${r.role}`}>{ROLE_NAME[r.role]}</span> “{r.transcript}”
        {r.corrections.map((x, i) => <em key={i}> · corrected: “{x}”</em>)}
        <small> {ago(r.at, now)}{r.gps ? ` · GPS ${r.gps.lat.toFixed(4)}, ${r.gps.lng.toFixed(4)}` : ''}</small>
      </span>
    </li>
  );
}

// which kinds of unit suit which needs
const SUITS: Record<UnitKind, Need[]> = {
  ambulance: ['ambulance', 'medical', 'stretcher', 'oxygen'],
  boat: ['boat', 'rescue'],
  airlift: ['airlift'],
  fire: ['fire'],
  supply: ['food', 'water', 'blankets', 'medicine', 'oxygen', 'shelter', 'wheelchair'],
  team: ['rescue', 'wheelchair', 'stretcher', 'medical', 'medicine'],
};
const dist = (a: Unit, i: Incident) => Math.hypot(a.pos.lat - i.loc.lat, a.pos.lng - i.loc.lng);

function IncidentCard({ inc, snap, now, act }: { inc: Incident; snap: Snapshot; now: number; act: (a: Record<string, unknown>) => void }) {
  const f = inc.fields;
  const reports = snap.reports.filter((r) => r.incidentId === inc.id);
  const dups = snap.incidents.filter((i) => i.dupOf === inc.id);
  const here = snap.dispatches.filter((d) => d.incidentId === inc.id);
  const unitName = (id: string) => snap.units.find((u) => u.id === id)?.name ?? id;

  // free units, best match for the needs first, then nearest
  const fits = (u: Unit) => (SUITS[u.kind].some((n) => f.needs.includes(n)) ? 0 : 1);
  const free = snap.units.filter((u) => u.status === 'idle').sort((a, b) => fits(a) - fits(b) || dist(a, inc) - dist(b, inc));
  const [unitId, setUnitId] = useState('');
  const pick = free.some((u) => u.id === unitId) ? unitId : free[0]?.id ?? '';

  return (
    <article className={`card p${inc.priority}`}>
      <div className="row">
        <span className={`badge p${inc.priority}`}>P{inc.priority}</span>
        <h3>{f.landmark ?? 'GPS position'}</h3>
        <small>{inc.loc.lat.toFixed(4)}, {inc.loc.lng.toFixed(4)}</small>
        <span className="grow" />
        <small>{ago(inc.createdAt, now)}</small>
      </div>
      <div className="chips">
        {f.people != null && <span className="chip">{f.people} people</span>}
        {f.families != null && <span className="chip">{f.families} families</span>}
        {f.critical != null && <span className="chip u-critical">{f.critical} critical</span>}
        <span className={`chip u-${f.urgency}`}>{f.urgency}</span>
        {f.needs.map((n) => <span key={n} className="chip need">{needText(n, f.qty[n], 'en')}</span>)}
        {f.blocked.map((b) => <span key={b} className="chip block">Blocked: {b}</span>)}
      </div>

      <details className="orig">
        <summary>Original reports ({reports.length})</summary>
        <ul>{reports.map((r) => <ReportLine key={r.id} r={r} now={now} />)}</ul>
      </details>

      {dups.length > 0 && (
        <div className="dups">
          <div className="dups-h">Likely duplicates ({dups.length}) — confirm each merge</div>
          {dups.map((d) => (
            <div key={d.id} className="dup">
              <ul>{snap.reports.filter((r) => r.incidentId === d.id).map((r) => <ReportLine key={r.id} r={r} now={now} />)}</ul>
              <div className="dup-btns">
                <button className="btn small primary" onClick={() => act({ type: 'merge', incidentId: d.id })}>Merge</button>
                <button className="btn small" onClick={() => act({ type: 'separate', incidentId: d.id })}>Keep separate</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="row dispatch">
        {here.map((d) => (
          <span key={d.id} className={`status s-${d.status.replace(/ /g, '-')}`}>{unitName(d.unitId)}: {d.status}</span>
        ))}
        <span className="grow" />
        {free.length > 0 ? (
          <>
            <select value={pick} onChange={(e) => setUnitId(e.target.value)} aria-label="Unit to dispatch">
              {free.map((u) => <option key={u.id} value={u.id}>{u.name}{fits(u) === 0 ? ' (best match)' : ''}</option>)}
            </select>
            <button className="btn small primary" onClick={() => act({ type: 'dispatch', incidentId: inc.id, unitId: pick })}>Dispatch</button>
          </>
        ) : (
          <small>All units busy</small>
        )}
        <button className="btn small" title="Close this incident" onClick={() => act({ type: 'resolve', incidentId: inc.id })}>Resolve</button>
      </div>
    </article>
  );
}

// ---------- channel ----------

const KIND_NAME: Record<Message['kind'], string> = { report: 'Report', talk: 'Talk', ack: 'Status', dispatch: 'Dispatch' };

function Channel({ snap, now, act }: { snap: Snapshot; now: number; act: (a: Record<string, unknown>) => void }) {
  const [text, setText] = useState('');
  const [hearing, setHearing] = useState(false);
  const session = useRef<Listening | null>(null);
  const [canListen, setCanListen] = useState(false);
  useEffect(() => setCanListen(sttSupported()), []);

  const send = (t: string) => {
    if (t.trim()) act({ type: 'broadcast', text: t.trim(), lang: 'en' });
    setText('');
  };
  const holdStart = () => {
    setHearing(true);
    session.current = listen('en', { hold: true, onInterim: setText, onDone: (t) => { setHearing(false); send(t); } });
  };

  return (
    <>
      <h2>Channel <small>everything said in this operation · {snap.members.length} people</small></h2>
      <form className="say" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Message all phones from Command…" aria-label="Message to all phones" />
        {canListen && (
          <button type="button" className={`btn ${hearing ? 'on' : ''}`} onPointerDown={holdStart} onPointerUp={() => session.current?.stop()} title="Hold to speak">Hold to speak</button>
        )}
        <button className="btn">Send</button>
      </form>
      <div className="feed">
        {snap.messages.length === 0 && <p className="empty">Nothing said yet.</p>}
        {[...snap.messages].reverse().map((m) => (
          <div key={m.id} className={`msg k-${m.kind} r-${m.role}`}>
            <span className={`k k-${m.kind}`}>{KIND_NAME[m.kind]}</span>
            <div>
              <b>{m.from}</b> <small>{ago(m.at, now)}{m.simulated ? ' · simulated' : ''}</small>
              <p>{m.text}</p>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
