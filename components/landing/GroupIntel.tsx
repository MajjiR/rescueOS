'use client';
// A mock of the group intelligence dashboard: every channel, the live talk, and what needs dispatching.
import { useEffect, useState } from 'react';

const CH = Array.from({ length: 16 }, (_, i) => i + 1);
const FEED = [
  { ch: 3, who: 'Fire crew A', lang: 'Hindi', text: 'Need a water tanker at gate 4, fire is spreading.', tag: 'Fire', p: 'P1' },
  { ch: 7, who: 'Medic team', lang: 'English', text: 'Two critical patients, need two stretchers.', tag: 'Medical', p: 'P1' },
  { ch: 1, who: 'Rescue boat 2', lang: 'Telugu', text: 'Six people on a roof in Singh Nagar.', tag: 'Rescue', p: 'P1' },
  { ch: 9, who: 'Crowd control', lang: 'Hindi', text: 'Gate B is packed, open gate C.', tag: 'Crowd', p: 'P2' },
  { ch: 5, who: 'Rig deck', lang: 'English', text: 'Gas reading high near pump 2.', tag: 'Hazard', p: 'P1' },
];

export default function GroupIntel() {
  const [n, setN] = useState(2);
  useEffect(() => { const t = setInterval(() => setN((v) => (v + 1) % FEED.length), 2600); return () => clearInterval(t); }, []);
  const live = FEED[n].ch;
  const shown = [0, 1, 2].map((k) => FEED[(n - k + FEED.length) % FEED.length]);

  return (
    <div className="gi">
      <div className="gi-bar"><i /><i /><i /><span>Group intelligence · Live operation</span><em><span className="ms-dot" />100 radios · 16 channels</em></div>
      <div className="gi-body">
        <aside className="gi-ch">
          <h4>Channels</h4>
          {CH.map((c) => (
            <div key={c} className={c === live ? 'on' : ''}>
              <span>CH {c}</span>
              <b>{Array.from({ length: 6 }, (_, k) => <i key={k} style={{ animationDelay: `${(c * 7 + k * 13) % 50 / 50}s` }} />)}</b>
            </div>
          ))}
        </aside>
        <section className="gi-feed">
          <h4>Heard just now</h4>
          {shown.map((f, i) => (
            <article key={`${n}-${i}`} className={i === 0 ? 'new' : ''}>
              <header><b>CH {f.ch}</b> {f.who} · {f.lang}<em className={f.p === 'P1' ? 'p1' : ''}>{f.p}</em></header>
              <p>{f.text}</p>
              <footer><span>{f.tag}</span><span>Logged</span></footer>
            </article>
          ))}
        </section>
        <section className="gi-side">
          <h4>Teams</h4>
          <div className="gi-stats">
            <div><b>24</b><span>units out</span></div>
            <div><b>7</b><span>open tasks</span></div>
            <div><b>3</b><span>waiting for you</span></div>
          </div>
          <h4>Dispatch</h4>
          <div className="gi-disp">
            <div><span>{FEED[n].text.split(',')[0]}</span><button type="button">Approve</button></div>
            <div className="done"><span>Boat 4 sent to Singh Nagar</span><b>✓ ETA 15 min</b></div>
            <div className="done"><span>Ambulance to Hall B</span><b>✓ On the way</b></div>
          </div>
        </section>
      </div>
    </div>
  );
}
