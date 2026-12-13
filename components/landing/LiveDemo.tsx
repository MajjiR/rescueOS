'use client';
// A looping, self-playing demo: a radio call is heard word by word, VoiceLink OS pulls
// out the fields one by one, ranks it, and an officer approves. Illustrative only.
import { useEffect, useState } from 'react';

const SCRIPTS = [
  { who: 'Team Two · Radio ch. 4', lang: 'Telugu → English', said: 'Singh Nagar, six people trapped on a roof, one elderly woman is critical, we need two stretchers. Budameru bridge is blocked.', p: 'P1', fields: ['Singh Nagar', '6 people', '1 critical', '2 stretchers', 'Blocked: Budameru Bridge'], act: 'Dispatch SDRF Team 3' },
  { who: 'Patrol 12 · PoliceOS', lang: 'English', said: 'Two-vehicle collision at the Ring Road flyover, one driver trapped, traffic fully blocked.', p: 'P1', fields: ['Ring Road flyover', '2 vehicles', '1 trapped', 'Road blocked'], act: 'Assign Traffic 3, call ambulance' },
  { who: 'Level 3 · MineOS', lang: 'Hindi → English', said: 'Methane is rising at the east heading, point eight percent, I am pulling the crew back.', p: 'P1', fields: ['Level 3, east heading', 'Methane 0.8%', 'Crew withdrawn'], act: 'Boost ventilation, hold entry' },
];

export default function LiveDemo() {
  const [n, setN] = useState(0);
  const [t, setT] = useState(0); // ticks within one script
  const s = SCRIPTS[n];
  const words = s.said.split(' ');
  const heard = Math.min(words.length, t);
  const fieldStart = words.length + 2;
  const shown = Math.max(0, Math.min(s.fields.length, t - fieldStart));
  const ranked = t > fieldStart + s.fields.length + 1;
  const approved = t > fieldStart + s.fields.length + 6;

  useEffect(() => {
    const id = setTimeout(() => {
      if (t > fieldStart + s.fields.length + 14) { setN((n + 1) % SCRIPTS.length); setT(0); }
      else setT(t + 1);
    }, t < words.length ? 110 : 260);
    return () => clearTimeout(id);
  }, [t, n, words.length, fieldStart, s.fields.length]);

  return (
    <div className="ld">
      <div className="ld-in">
        <div className="ld-h"><span className={`ld-mic ${heard < words.length ? 'on' : ''}`}><i /><i /><i /><i /><i /></span><b>{s.who}</b><small>{s.lang}</small></div>
        <p className="ld-said">
          {words.map((w, i) => <span key={i} className={i < heard ? 'on' : ''}>{w} </span>)}
        </p>
      </div>
      <div className="ld-arrow" aria-hidden="true"><span className={heard >= words.length ? 'go' : ''} /></div>
      <div className="ld-out">
        <div className="ld-h"><b>Incident</b>{ranked && <em className="ld-p">{s.p} · Critical</em>}</div>
        <div className="ld-fields">
          {s.fields.map((f, i) => <span key={f} className={i < shown ? 'on' : ''} style={{ ['--i' as string]: i }}>{f}</span>)}
        </div>
        <div className={`ld-act ${ranked ? 'on' : ''}`}>
          <span>{s.act}</span>
          <button tabIndex={-1} className={approved ? 'done' : ''}>{approved ? '✓ Approved by officer' : 'Approve'}</button>
        </div>
      </div>
      <div className="ld-dots">{SCRIPTS.map((_, i) => <i key={i} className={i === n ? 'on' : ''} />)}</div>
    </div>
  );
}
