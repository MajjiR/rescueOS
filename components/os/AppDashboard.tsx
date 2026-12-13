'use client';
// One dashboard shell for every VoiceLink OS app. It plays that app's scripted
// scenario: a voice report arrives, is turned into a structured card, and a
// person approves the action. Nothing is sent anywhere; it is a labelled
// simulation, so no call, message or dispatch is ever faked as real.
import VoiceMark from '@/components/VoiceMark';
import { useEffect, useMemo, useRef, useState } from 'react';
import { APPS, LEVEL_LABEL, type Level, type OsApp } from '@/lib/os/apps';
import './os.css';

type Status = 'new' | 'approved' | 'done';
type Log = { at: string; text: string };

const clock = (i: number) => {
  const m = 9 * 60 + 41 + i * 3;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export default function AppDashboard({ app }: { app: OsApp }) {
  const total = app.events.length;
  const [shown, setShown] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [status, setStatus] = useState<Record<number, Status>>({});
  const [busy, setBusy] = useState<Record<string, number>>({});
  const [log, setLog] = useState<Log[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const logged = useRef(0);

  useEffect(() => {
    if (!playing || shown >= total) return;
    const t = setTimeout(() => setShown((s) => Math.min(total, s + 1)), 4200 / speed);
    return () => clearTimeout(t);
  }, [playing, shown, total, speed]);

  useEffect(() => {
    for (; logged.current < shown; logged.current++) {
      const e = app.events[logged.current];
      setLog((l) => [{ at: clock(logged.current), text: `Heard ${e.who}: ${e.title}` }, ...l]);
    }
  }, [shown, app.events]);

  const items = useMemo(() => app.events.slice(0, shown).map((e, i) => ({ e, i, s: status[i] ?? 'new' as Status })), [app.events, shown, status]);
  const col = (s: Status) => items.filter((x) => x.s === s).reverse();
  const open1 = items.filter((x) => x.s !== 'done');
  const critical = open1.filter((x) => x.e.level === 1).length;

  const approve = (i: number) => {
    const e = app.events[i];
    setStatus((s) => ({ ...s, [i]: 'approved' }));
    if (e.unit) setBusy((b) => ({ ...b, [e.unit!]: i }));
    setLog((l) => [{ at: clock(shown - 1), text: `Officer approved: ${e.action}. Simulation, nothing was sent.` }, ...l]);
  };
  const finish = (i: number) => {
    const e = app.events[i];
    setStatus((s) => ({ ...s, [i]: 'done' }));
    if (e.unit) setBusy((b) => { const n = { ...b }; if (n[e.unit!] === i) delete n[e.unit!]; return n; });
    setLog((l) => [{ at: clock(shown - 1), text: `Closed: ${e.title}` }, ...l]);
  };
  const restart = () => { setShown(1); setStatus({}); setBusy({}); setLog([]); setOpen(null); logged.current = 0; setPlaying(true); };

  const latest = app.events[shown - 1];
  const free = app.units.length - Object.keys(busy).length;

  return (
    <div className="os" style={{ ['--ac' as string]: app.accent }}>
      <aside className="os-nav">
        <a className="os-logo" href="/"><VoiceMark size={20} />VoiceLink OS</a>
        <p className="os-nav-h">Apps</p>
        <nav>
          {APPS.map((a) => (
            <a key={a.slug} href={a.href} className={a.slug === app.slug ? 'on' : ''} style={{ ['--ac' as string]: a.accent }}>
              <i />{a.name}
            </a>
          ))}
        </nav>
        <p className="os-nav-foot">Simulated data. Nothing is sent to anyone.</p>
      </aside>

      <main className="os-main">
        <header className="os-top">
          <div>
            <h1>{app.name}</h1>
            <p>{app.tagline}</p>
          </div>
          <div className="os-ctl">
            <span className="os-prog">{shown} of {total} reports</span>
            <button className="os-btn dark" onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : shown >= total ? 'Finished' : 'Play'}</button>
            <button className="os-btn" onClick={() => setSpeed((x) => (x === 1 ? 2 : x === 2 ? 4 : 1))}>{speed}×</button>
            <button className="os-btn" onClick={restart}>Restart</button>
          </div>
        </header>

        <section className="os-kpis" aria-label="Summary">
          <Kpi n={open1.length} l="Open" />
          <Kpi n={critical} l="Critical" tone="bad" />
          <Kpi n={col('new').length} l="Awaiting approval" tone="warn" />
          <Kpi n={col('done').length} l="Closed" tone="ok" />
          <Kpi n={free} l="Units free" />
        </section>

        <div className="os-grid">
          <div className="os-board">
            {([['new', 'Needs approval'], ['approved', 'Approved'], ['done', 'Closed']] as const).map(([k, label]) => (
              <section key={k} className="os-col">
                <header><h2>{label}</h2><span>{col(k).length}</span></header>
                <div className="os-cards">
                  {col(k).length === 0 && <p className="os-none">{k === 'new' ? (shown >= total ? 'Nothing waiting.' : 'Listening for the next report…') : 'Nothing here yet.'}</p>}
                  {col(k).map(({ e, i }) => (
                    <article key={i} className={`os-card l${e.level}`}>
                      <div className="os-card-h">
                        <span className={`os-lvl l${e.level}`}>{LEVEL_LABEL[e.level]}</span>
                        <time>{clock(i)}</time>
                      </div>
                      <h3>{e.title}</h3>
                      <p className="os-place">{e.place}</p>
                      <div className="os-chips">{e.facts.map((f) => <span key={f}>{f}</span>)}</div>
                      <button className="os-more" onClick={() => setOpen(open === i ? null : i)}>{open === i ? 'Hide original' : 'Heard original'}</button>
                      {open === i && <p className="os-quote">“{e.say}”</p>}
                      {k === 'new' && (
                        <div className="os-act">
                          <small>{e.action}</small>
                          <button className="os-btn dark" onClick={() => approve(i)}>{app.approve}</button>
                        </div>
                      )}
                      {k === 'approved' && (
                        <div className="os-act">
                          <small>{e.unit ? `${e.unit} assigned` : 'Approved'}</small>
                          <button className="os-btn" onClick={() => finish(i)}>Mark closed</button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </div>

          <div className="os-rail">
            <section className="os-pane">
              <header><h2>Voice feed</h2><small>{app.who}</small></header>
              <div className="os-scroll">
                {[...items].reverse().map(({ e, i }) => (
                  <article key={i} className={`os-say ${i === shown - 1 ? 'now' : ''}`}>
                    <div className="os-say-h"><b>{e.who}</b><time>{clock(i)}</time></div>
                    <p>“{e.say}”</p>
                  </article>
                ))}
              </div>
            </section>
            <section className="os-pane">
              <header><h2>Units</h2><small>{free} free</small></header>
              <ul className="os-units">
                {app.units.map((u) => {
                  const job = busy[u];
                  return (
                    <li key={u}>
                      <span className={`os-dot ${job !== undefined ? 'busy' : ''}`} />
                      <b>{u}</b>
                      <small>{job !== undefined ? app.events[job].title : 'Free'}</small>
                    </li>
                  );
                })}
              </ul>
            </section>
            <section className="os-pane">
              <header><h2>Activity</h2></header>
              <ol className="os-scroll os-log">
                {log.map((l, k) => <li key={k}><time>{l.at}</time><span>{l.text}</span></li>)}
              </ol>
            </section>
          </div>
        </div>

        <p className="os-foot">{latest ? `Latest: ${latest.who}, ${clock(shown - 1)}. ` : ''}Scripted simulation. Voice reports, units and actions are made up.</p>
      </main>
    </div>
  );
}

function Kpi({ n, l, tone }: { n: number; l: string; tone?: 'bad' | 'warn' | 'ok' }) {
  return <div className={`os-kpi ${tone ?? ''}`}><b>{n}</b><span>{l}</span></div>;
}
