'use client';
// The widgets of a real operation. Everything in them was said by somebody: each row names who
// and when, and holding the pointer over it shows the words. See lib/live-widgets.ts.
import { useState } from 'react';
import { countsOf, toneOf } from '@/lib/live-widgets';
import { needText } from '@/lib/phrases';
import type { Incident, LiveWidget, Need, WidgetRow } from '@/lib/types';
import './widgets.css';

const ago = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 5 ? 'now' : s < 60 ? `${s} sec ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; };
const who = (r: WidgetRow, now: number) => (r.at ? `${r.from?.replace(/^Radio \((.*)\)$/, '$1')} · ${ago(now - r.at)}` : 'Not heard yet');
const num = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });

/** The end of the scale: 100 for percent, otherwise a little above the limit and everything heard. */
const top = (w: LiveWidget, r: WidgetRow) => {
  const unit = r.unit ?? w.unit, same = w.rows.filter((x) => (x.unit ?? w.unit) === unit);
  const most = Math.max(w.limit !== null && unit === w.unit ? w.limit * 1.25 : 0, ...same.flatMap((x) => x.past.map(([, n]) => n)));
  return unit === '%' ? Math.max(100, most) : most * 1.1 || 1;
};

function Levels({ w, now }: { w: LiveWidget; now: number }) {
  return (
    <ul className="tw-levels">
      {w.rows.map((r) => {
        const tone = toneOf(w, r), max = top(w, r), limited = w.limit !== null && (r.unit ?? w.unit) === w.unit;
        return (
          <li key={r.name} title={r.text ?? undefined}>
            <span className="tw-name">{r.name}<small>{who(r, now)}</small></span>
            <span className="tw-n">{tone === 'bad' && <em>{limited ? (w.bad === 'above' ? 'High' : 'Low') : 'Problem'}</em>}{r.value === null ? '–' : <><b>{num(r.value)}</b> {r.unit ?? w.unit}</>}</span>
            {/* a bar needs a scale: percent, or a limit. "120 litres" does not say how big the tank is */}
            {(limited || (r.unit ?? w.unit) === '%') && <span className={`tw-bar${tone === 'bad' ? ' bad' : ''}`}><i style={{ width: `${Math.min(100, Math.max(0, ((r.value ?? 0) / max) * 100))}%` }} />{limited && <s style={{ left: `${Math.min(100, (w.limit! / max) * 100)}%` }} />}</span>}
          </li>
        );
      })}
    </ul>
  );
}

const Board = ({ w, now }: { w: LiveWidget; now: number }) => (
  <ul className="tw-board">
    {w.rows.map((r) => (
      <li key={r.name} title={r.text ?? undefined}>
        <span className="tw-name">{r.name}<small>{who(r, now)}</small></span>
        <span className={`tw-state ${r.tone}`}>{r.status ?? (r.value !== null ? `${num(r.value)} ${r.unit ?? ''}` : '–')}</span>
      </li>
    ))}
  </ul>
);

function Trend({ w, now }: { w: LiveWidget; now: number }) {
  const [over, setOver] = useState<number | null>(null);
  const r = w.rows[0];
  if (!r?.past.length) return null;
  const from = r.past[0][0], long = Math.max(1, now - from), max = top(w, r);
  const x = (t: number) => Math.min(100, ((t - from) / long) * 100), y = (n: number) => 100 - Math.max(0, n / max) * 100;
  const last = r.past[r.past.length - 1];
  const shown = over === null ? null : r.past.reduce((a, b) => (Math.abs(x(b[0]) - over) < Math.abs(x(a[0]) - over) ? b : a));
  const [t, n] = shown ?? last;
  const bad = toneOf(w, { ...r, value: n }) === 'bad';
  return (
    <div className="tw-trend">
      <p title={r.text ?? undefined}><b>{num(n)}</b> {r.unit ?? w.unit} {bad && <em>{w.limit === null ? 'Problem' : w.bad === 'above' ? 'High' : 'Low'}</em>} <small>{shown ? ago(now - t) : who(r, now)}</small></p>
      <div className="tw-plot" role="img" aria-label={`${w.title}: ${r.past.map(([, v]) => num(v)).join(', ')} ${r.unit ?? ''}`}
        onPointerMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); setOver(((e.clientX - b.left) / b.width) * 100); }} onPointerLeave={() => setOver(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {w.limit !== null && <line className="tw-limit" x1="0" x2="100" y1={y(w.limit)} y2={y(w.limit)} />}
          {shown && <line className="tw-cross" x1={x(t)} x2={x(t)} y1="0" y2="100" />}
          {/* a value holds until somebody says another one */}
          <polyline points={[...r.past.flatMap(([a, v], i) => (i ? [`${x(a)},${y(r.past[i - 1][1])}`, `${x(a)},${y(v)}`] : [`${x(a)},${y(v)}`])), `100,${y(last[1])}`].join(' ')} />
        </svg>
        <i className="tw-dot" style={{ left: `${shown ? x(t) : 100}%`, top: `${y(n)}%` }} />
      </div>
      {w.limit !== null && <small className="tw-key"><i />{w.bad === 'above' ? 'Highest' : 'Lowest'} allowed: {num(w.limit)} {w.unit}</small>}
    </div>
  );
}

/** Counted from the actions, so it is always in step with them. */
function Counts({ by, requests }: { by: 'place' | 'need'; requests: Incident[] }) {
  const rows = countsOf(by, requests), most = Math.max(1, ...rows.map((r) => r.open + r.done));
  return (
    <ul className="tw-levels">
      {rows.map((r) => (
        <li key={r.name}>
          <span className="tw-name">{by === 'need' ? needText(r.name as Need, undefined, 'en') : r.name}</span>
          <span className="tw-n"><b>{r.open}</b> open{r.done > 0 && `, ${r.done} resolved`}</span>
          <span className="tw-bar two"><i style={{ width: `${(r.open / most) * 100}%` }} /><u style={{ width: `${(r.done / most) * 100}%` }} /></span>
        </li>
      ))}
    </ul>
  );
}

export default function LiveWidgets({ list, now, remove, requests = [] }: { list: LiveWidget[]; now: number; remove?: (id: string) => void; requests?: Incident[] }) {
  if (!list.length) return <p className="tw-none">No widgets yet. The AI adds one here when people report something worth watching, for example &ldquo;Gate B is 80 percent full&rdquo;.</p>;
  return (
    <section className="tw" aria-label="Widgets, filled from what people say">
      {list.map((w) => (
        <article key={w.id} className={w.heard ? 'added' : undefined}>
          <header><h2>{w.title}</h2>{w.heard && <small title={w.why || undefined}>{w.why ? 'Added by AI' : 'Added from the radio'}</small>}{remove && <button className="tw-x" title="Remove this widget" aria-label={`Remove ${w.title}`} onClick={() => remove(w.id)}>×</button>}</header>
          {w.why && <p className="tw-why">{w.why}</p>}
          {w.counts ? <Counts by={w.counts} requests={requests} /> : !w.rows.length || (w.kind === 'trend' && !w.rows[0].past.length) ? (
            <p className="tw-empty">Nothing said yet.{w.say && <> Try: &ldquo;{w.say}&rdquo;</>}</p>
          ) : w.kind === 'levels' ? <Levels w={w} now={now} /> : w.kind === 'board' ? <Board w={w} now={now} /> : <Trend w={w} now={now} />}
        </article>
      ))}
    </section>
  );
}
