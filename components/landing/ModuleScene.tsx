'use client';
// Hero scene: the dongle sits on a laptop, picks up every walkie-talkie in range, and hands the talk to the dashboard.
import { useEffect, useState } from 'react';
import { Dongle } from './Dongle';
import { Walkie } from './Peeps';

const RADIOS = [
  { x: 10, y: 15, ch: 'CH 1', who: 'Rescue boat 2', said: 'Six people on a roof, Singh Nagar' },
  { x: 10, y: 44, ch: 'CH 3', who: 'Fire crew A', said: 'Need a water tanker at gate 4' },
  { x: 10, y: 73, ch: 'CH 5', who: 'Rig deck', said: 'Gas reading high near pump 2' },
  { x: 90, y: 15, ch: 'CH 7', who: 'Medic team', said: 'Two critical, need stretchers' },
  { x: 90, y: 44, ch: 'CH 9', who: 'Crowd control', said: 'Gate B crowded, open gate C' },
  { x: 90, y: 73, ch: 'CH 12', who: 'Security', said: 'Lost child at the east stand' },
];

export default function ModuleScene() {
  const [on, setOn] = useState(0);
  const [count, setCount] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setOn((v) => (v + 1) % RADIOS.length), 1800);
    const c = setInterval(() => setCount((v) => (v >= 100 ? 100 : v + 3)), 40);
    return () => { clearInterval(t); clearInterval(c); };
  }, []);
  const r = RADIOS[on];

  return (
    <div className="ms">
      <svg className="ms-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {RADIOS.map((p, i) => (
          <line key={i} x1={p.x} y1={p.y} x2="50" y2="46" className={i === on ? 'on' : ''} />
        ))}
      </svg>
      <div className="ms-rings" aria-hidden="true"><i /><i /><i /></div>

      {RADIOS.map((p, i) => (
        <div key={p.ch} className={`ms-radio ${i === on ? 'on' : ''}`} style={{ left: `${p.x}%`, top: `${p.y}%` }}>
          <Walkie on={i === on} />
          <span><b>{p.ch}</b>{p.who}</span>
        </div>
      ))}

      <div className="ms-core">
        <Dongle />
      </div>

      <div className="ms-feed" key={on}>
        <small><span className="ms-dot" />{r.ch} · {r.who}</small>
        <p>&ldquo;{r.said}&rdquo;</p>
      </div>

      <div className="ms-count"><b>{count}</b><span>radios<br />in range</span></div>
    </div>
  );
}
