'use client';
// The widgets of a template while its simulation plays. Sample readings, see lib/widgets.ts.
import { useState } from 'react';
import { valueAt, type Widget } from '@/lib/widgets';
import './widgets.css';

const at = (t: number) => `0:${String(Math.round(t)).padStart(2, '0')}`;

function Levels({ w, t }: { w: Extract<Widget, { kind: 'levels' }>; t: number }) {
  return (
    <ul className="tw-levels">
      {w.rows.map((r) => {
        const n = valueAt(r.at, t);
        const bad = r.bad === 'above' ? n > r.limit : n < r.limit;
        return (
          <li key={r.name} title={`${r.name}: ${n} ${r.unit}. ${r.bad === 'above' ? 'Highest' : 'Lowest'} allowed: ${r.limit} ${r.unit}`}>
            <span className="tw-name">{r.name}</span>
            <span className="tw-n">{bad && <em>{r.bad === 'above' ? 'High' : 'Low'}</em>}<b>{n}</b> {r.unit}</span>
            <span className={`tw-bar${bad ? ' bad' : ''}`}><i style={{ width: `${Math.min(100, (n / r.max) * 100)}%` }} /><s style={{ left: `${(r.limit / r.max) * 100}%` }} /></span>
          </li>
        );
      })}
    </ul>
  );
}

function Board({ w, t }: { w: Extract<Widget, { kind: 'board' }>; t: number }) {
  return (
    <ul className="tw-board">
      {w.rows.map((r) => {
        const [, status, tone] = r.at.reduce((now, next) => (next[0] <= t ? next : now), r.at[0]);
        return <li key={r.name}><span className="tw-name">{r.name}<small>{r.note}</small></span><span className={`tw-state ${tone}`}>{status}</span></li>;
      })}
    </ul>
  );
}

function Trend({ w, t, end }: { w: Extract<Widget, { kind: 'trend' }>; t: number; end: number }) {
  const [over, setOver] = useState<number | null>(null);
  const seen = w.at.filter(([when]) => when <= t);
  const now = valueAt(w.at, t);
  const points = [...seen, [t, now] as [number, number]];
  const x = (v: number) => (v / end) * 100, y = (v: number) => 100 - (v / w.max) * 100;
  const shown = over === null ? null : seen.reduce((a, b) => (Math.abs(b[0] - over) < Math.abs(a[0] - over) ? b : a));
  const [px, pv] = shown ?? [t, now];
  return (
    <div className="tw-trend">
      <p><b>{pv.toLocaleString('en-IN')}</b> {w.unit} <small>{shown ? `at ${at(px)}` : 'now'}</small></p>
      <div className="tw-plot" role="img" aria-label={`${w.title}: ${now} ${w.unit} now. ${w.limitName}: ${w.limit} ${w.unit}.`}
        onPointerMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); setOver(((e.clientX - b.left) / b.width) * end); }} onPointerLeave={() => setOver(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line className="tw-limit" x1="0" x2="100" y1={y(w.limit)} y2={y(w.limit)} />
          {shown && <line className="tw-cross" x1={x(px)} x2={x(px)} y1="0" y2="100" />}
          <polyline points={points.map(([a, b]) => `${x(a)},${y(b)}`).join(' ')} />
        </svg>
        <i className="tw-dot" style={{ left: `${x(px)}%`, top: `${y(pv)}%` }} />
      </div>
      <small className="tw-key"><i />{w.limitName}: {w.limit.toLocaleString('en-IN')} {w.unit}</small>
    </div>
  );
}

/** `t`: seconds into the story; `end`: how long it is. */
export default function Widgets({ list, t, end }: { list: Widget[]; t: number; end: number }) {
  return (
    <section className="tw" aria-label="Template widgets, sample data">
      {list.map((w) => (
        <article key={w.title}>
          <header><h2>{w.title}</h2><small>Sample data</small></header>
          {w.kind === 'levels' ? <Levels w={w} t={t} /> : w.kind === 'board' ? <Board w={w} t={t} /> : <Trend w={w} t={t} end={end} />}
        </article>
      ))}
    </section>
  );
}
