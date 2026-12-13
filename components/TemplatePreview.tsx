'use client';
// How the dashboard of a template looks in use, before anything is started. The widgets are the
// real ones with invented rows in them, and every part says what puts something there.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import LiveWidgets from '@/components/LiveWidgets';
import { UNIT_ICON } from '@/components/OpMap';
import { toneOf } from '@/lib/live-widgets';
import { exampleWidgets } from '@/lib/template-samples';
import type { MyTemplate, WidgetSample } from '@/lib/types';
import './template-preview.css';

export type Previewed = Pick<MyTemplate, 'title' | 'brief' | 'units' | 'widgets'> & { samples?: WidgetSample[][]; tasks?: string[]; grows?: boolean };

export default function TemplatePreview({ t, close, children }: { t: Previewed; close: () => void; children?: React.ReactNode }) {
  const [now] = useState(() => Date.now());
  const box = useRef<HTMLDivElement>(null);
  const end = useRef(close);
  useEffect(() => { end.current = close; });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') end.current(); };
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', key);
    return () => { document.body.style.overflow = scroll; window.removeEventListener('keydown', key); before?.focus(); };
  }, []);

  const widgets = exampleWidgets(t.widgets, now, t.samples);
  // what could be asked for: from the template's own story, or from the rows that are in trouble
  const rows = widgets.flatMap((w) => w.rows.map((r) => ({ tone: toneOf(w, r), text: `${r.name}: ${r.status?.toLowerCase() ?? `${r.value} ${r.unit ?? ''}`.trim()}` })));
  const trouble = ['bad', 'warn'].flatMap((tone) => rows.filter((r) => r.tone === tone).map((r) => r.text));
  const tasks = [...new Set((t.tasks?.length ?? 0) > 1 ? t.tasks! : trouble.length ? trouble : ['Something needs attention'])].slice(0, 3);
  const free = t.units.length - 1;

  return createPortal(
    <div className="tp" role="dialog" aria-modal="true" aria-label={`Preview of ${t.title}`} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="tp-box" ref={box} tabIndex={-1}>
        <header className="tp-top">
          <div><h1>{t.title}</h1><p>Preview with example data. A real zone starts empty and fills from your radios.</p></div>
          {children}
          <button className="pbtn soft" onClick={close}>Close</button>
        </header>

        <div className="tp-dash">
          <div className="tp-stats" aria-label="Numbers">
            {[[tasks.length, 'Open actions'], [1, 'Critical'], [tasks.length - 1, 'Nobody on it yet'], [free, 'Teams free']].map(([n, label]) => <div key={label} className="ctl-stat"><b>{n}</b><span>{label}</span></div>)}
          </div>

          <h2>Widgets <small>{t.grows ? 'None at first. The AI adds one when people report something worth watching, like these.' : 'One for each thing this work watches. The AI adds another only when it is needed.'}</small></h2>
          <LiveWidgets list={widgets} now={now} />

          <div className="tp-cols">
            <section>
              <h2>Actions <small>Open {tasks.length} · Resolved 1</small></h2>
              <p>What people ask for or warn about, most urgent first.</p>
              {tasks.map((x, i) => <div key={x} className={`tp-task p${i + 1}`}><b>P{i + 1}</b><span>{x}</span><small>{i === 0 ? `${t.units[0]?.name ?? 'A team'} on the way` : 'Nobody on it yet'}</small></div>)}
              <div className="tp-task done"><b>✓</b><span>First aid, main entrance</span><small>Resolved by radio: &ldquo;he is fine now&rdquo;</small></div>
            </section>
            <section>
              <h2>Map</h2>
              <p>Your zone, with its gates and buildings.</p>
              <div className="tp-map" aria-hidden="true">
                <svg viewBox="0 0 300 190" preserveAspectRatio="xMidYMid slice">
                  <path className="road" d="M-10 60 L310 25 M70 -10 L110 200 M-10 150 L310 130 M225 -10 L205 200" />
                  <path className="zone" d="M55 48 L190 30 L250 78 L232 152 L120 166 L48 120 Z" />
                </svg>
                {tasks.map((x, i) => <i key={x} className={`p${i + 1}`} style={{ left: `${[38, 66, 52][i]}%`, top: `${[40, 34, 68][i]}%` }}>{i + 1}</i>)}
              </div>
            </section>
            <section>
              <h2>Teams</h2>
              <p>Send them from an action, or by telling the AI.</p>
              <ul>{t.units.map((u, i) => <li key={i}><span className="u-icon">{UNIT_ICON[u.kind]}</span>{u.name}<small>{i ? 'Free' : 'On the way'}</small></li>)}</ul>
            </section>
          </div>

          <p className="tp-also"><b>On every dashboard:</b> live radio with each message as it is said, Ask AI, the report, Excel export and Telegram alerts.</p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
