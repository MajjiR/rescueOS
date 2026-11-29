'use client';
import { useEffect, useState } from 'react';
import { act, useSnapshot } from '@/lib/client';
import { PLACES, midpoint } from '@/lib/gazetteer';
import type { Incident, Report, Snapshot } from '@/lib/types';

const ago = (t: number, now: number) => {
  const m = Math.max(0, Math.round((now - t) / 60000));
  return m < 1 ? 'just now' : `${m} min ago`;
};

export default function Dashboard() {
  const { snap, online, refresh } = useSnapshot(1500);
  const [now, setNow] = useState(0);
  useEffect(() => setNow(Date.now()), [snap]);

  const run = async (action: Record<string, unknown>) => {
    await act(action);
    refresh();
  };

  if (!snap) return <main className="dash"><p className="empty">Connecting…</p></main>;

  const queue = snap.incidents.filter((i) => !i.dupOf);
  const c = snap.counters;

  return (
    <main className="dash">
      <header className="top">
        <div className="brand">
          Rescue<span>OS</span> <small>Command centre</small>
        </div>
        {!online && <span className="offline">Server unreachable</span>}
        <div className="grow" />
        {snap.phoneUrls[0] && (
          <span className="phone">
            Phone: <a href="/m" target="_blank">{snap.phoneUrls[0]}</a>
          </span>
        )}
        <button className="btn primary" onClick={() => run({ type: 'demo' })}>Load demo</button>
        <button className="btn" onClick={() => run({ type: 'reset' })}>Clear</button>
      </header>

      <section className="counters">
        <Counter n={c.criticalSurvivors} label="Critical survivors" tone="p1" />
        <Counter n={c.medical} label="Medical" />
        <Counter n={c.food} label="Food" />
        <Counter n={c.water} label="Water" />
        <Counter n={c.blockedLanes} label="Blocked lanes" tone="p2" />
        <Counter n={c.uncheckedLanes} label="Unchecked lanes" />
      </section>

      <div className="cols">
        <section className="queue">
          <h2>
            Incidents <small>{queue.length} open · {snap.reports.length} reports</small>
          </h2>
          {queue.length === 0 && (
            <p className="empty">No reports yet. Speak one from the phone, or press “Load demo”.</p>
          )}
          {queue.map((inc) => (
            <IncidentCard key={inc.id} inc={inc} snap={snap} now={now} run={run} />
          ))}
        </section>

        <section className="side">
          <h2>Map <small>schematic, demo area</small></h2>
          <AreaMap snap={snap} />
          <div className="legend">
            <span><i className="dot p1" />P1</span>
            <span><i className="dot p2" />P2</span>
            <span><i className="dot p3" />P3</span>
            <span><i className="dot p4" />P4</span>
            <span><i className="ln blocked" />Blocked</span>
            <span><i className="ln unchecked" />Unchecked</span>
            <span><i className="ln checked" />Checked</span>
            <span><i className="sq" />Team</span>
          </div>
          <h2>Teams</h2>
          <div className="teams">
            {snap.teams.map((t) => {
              const d = snap.dispatches.filter((x) => x.teamId === t.id && x.status !== 'done').pop();
              return (
                <div key={t.id} className="team">
                  <b>{t.name}</b>
                  <span className={`status s-${t.status.replace(/ /g, '-')}`}>{t.status}</span>
                  <p>{d ? d.instruction : 'Available'}</p>
                </div>
              );
            })}
          </div>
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

function ReportLine({ r, now }: { r: Report; now: number }) {
  return (
    <li>
      <span className="lang">{r.lang}</span>
      <span>
        “{r.transcript}”
        {r.corrections?.map((x, i) => <em key={i}> · corrected: “{x}”</em>)}
        <small> {ago(r.createdAt, now)}</small>
      </span>
    </li>
  );
}

function IncidentCard({
  inc, snap, now, run,
}: {
  inc: Incident; snap: Snapshot; now: number; run: (a: Record<string, unknown>) => void;
}) {
  const f = inc.fields;
  const reports = snap.reports.filter((r) => r.incidentId === inc.id);
  const dups = snap.incidents.filter((i) => i.dupOf === inc.id);
  const active = snap.dispatches.filter((d) => d.incidentId === inc.id && d.status !== 'done');
  const done = snap.dispatches.filter((d) => d.incidentId === inc.id && d.status === 'done');
  const free = snap.teams.filter((t) => t.status === 'idle');
  const [teamId, setTeamId] = useState('');
  const pick = free.some((t) => t.id === teamId) ? teamId : free[0]?.id ?? '';
  const teamName = (id: string) => snap.teams.find((t) => t.id === id)?.name ?? id;

  return (
    <article className={`card p${inc.priority}`}>
      <div className="row">
        <span className={`badge p${inc.priority}`}>P{inc.priority}</span>
        <h3>{f.landmark ?? 'Location not given'}</h3>
        <span className="grow" />
        <small>{ago(inc.createdAt, now)}</small>
      </div>
      <div className="chips">
        {f.people != null && <span className="chip">{f.people} people</span>}
        <span className={`chip u-${f.urgency}`}>{f.urgency}</span>
        {f.needs.map((n) => <span key={n} className="chip need">{n}</span>)}
        {f.blocked.map((b) => <span key={b} className="chip block">⛔ {b}</span>)}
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
              <ul>
                {snap.reports.filter((r) => r.incidentId === d.id).map((r) => <ReportLine key={r.id} r={r} now={now} />)}
              </ul>
              <div className="dup-btns">
                <button className="btn small primary" onClick={() => run({ type: 'merge', incidentId: d.id })}>Merge</button>
                <button className="btn small" onClick={() => run({ type: 'separate', incidentId: d.id })}>Keep separate</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="row dispatch">
        {active.map((d) => (
          <span key={d.id} className={`status s-${d.status.replace(/ /g, '-')}`}>
            {teamName(d.teamId)}: {d.status}
          </span>
        ))}
        {done.map((d) => <span key={d.id} className="status s-done">{teamName(d.teamId)}: done</span>)}
        <span className="grow" />
        {free.length > 0 ? (
          <>
            <select value={pick} onChange={(e) => setTeamId(e.target.value)} aria-label="Team">
              {free.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <button className="btn small" onClick={() => run({ type: 'dispatch', incidentId: inc.id, teamId: pick })}>
              Dispatch
            </button>
          </>
        ) : (
          <small>All teams busy</small>
        )}
      </div>
    </article>
  );
}

function AreaMap({ snap }: { snap: Snapshot }) {
  const pins = snap.incidents.filter((i) => !i.dupOf && i.placeId);
  return (
    <svg className="map" viewBox="0 0 100 70" role="img" aria-label="Area map">
      {PLACES.map((p) => {
        const [[x1, y1], [x2, y2]] = p.line;
        const [mx, my] = midpoint(p);
        const vertical = Math.abs(x2 - x1) < Math.abs(y2 - y1);
        return (
          <g key={p.id}>
            <line className={`lane ${snap.lanes[p.id]}`} x1={x1} y1={y1} x2={x2} y2={y2} />
            <text className="lane-label" x={vertical ? mx + 3.8 : mx} y={vertical ? my + 0.8 : my + 5} textAnchor={vertical ? 'start' : 'middle'}>
              {p.name}
            </text>
          </g>
        );
      })}
      {pins.map((inc) => {
        const [x, y] = midpoint(PLACES.find((p) => p.id === inc.placeId)!);
        return (
          <g key={inc.id} className={`pin p${inc.priority}`}>
            <circle cx={x} cy={y} r={2.8} />
            <text x={x} y={y + 0.9} textAnchor="middle">P{inc.priority}</text>
          </g>
        );
      })}
      {snap.teams.map((t) => (
        <g key={t.id} className="team-pin">
          <rect x={t.x - 2} y={t.y - 2} width={4} height={4} rx={0.8} />
          <text x={t.x} y={t.y + 0.9} textAnchor="middle">{t.name.split(' ')[1][0]}</text>
        </g>
      ))}
    </svg>
  );
}
