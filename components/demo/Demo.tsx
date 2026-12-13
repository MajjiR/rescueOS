'use client';
// The public demo: the real dashboard, with a guided story on top of it that reads like a
// presentation. No login and no server behind it, see lib/demo/backend.ts.
import { useCallback, useEffect, useRef, useState } from 'react';
import CommandCentre from '@/app/rescue/page';
import { install, receive, talk } from '@/lib/demo/backend';
import { CONTACT } from '@/lib/demo/mode';
import { CODE, STEPS, play, replay, setScene } from '@/lib/demo/story';
import { speak } from '@/lib/speech';
import { getOp } from '@/lib/store';
import './demo.css';

type At = 'welcome' | 'end' | 'off' | number;
type Box = { x: number; y: number; w: number; h: number };

const button = (root: string, words: string) => [...document.querySelectorAll<HTMLButtonElement>(`${root} button`)].find((b) => b.textContent?.trim() === words);
const closeDialogs = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
async function press(root: string, words: string, stopped: () => boolean) {
  for (let i = 0; i < 25 && !stopped(); i++) {
    const b = button(root, words);
    if (b && !b.disabled) return b.click();
    await new Promise((r) => setTimeout(r, 120));
  }
}

export default function Demo() {
  const [ready, setReady] = useState(false);
  const [at, setAt] = useState<At>('welcome');
  const [busy, setBusy] = useState(false); // somebody is talking on the radio
  const [sound, setSound] = useState(false);
  const [shown, setShown] = useState(0); // redraws the dashboard on another operation
  const run = useRef(0);

  useEffect(() => {
    install();
    window.history.replaceState(null, '', '/demo'); // operations live in memory, so an old address has nothing behind it
    setReady(true);
  }, []);

  const openOp = () => { window.history.replaceState(null, '', `/demo?op=${CODE}`); setShown((x) => x + 1); };

  /** Show step `i`. Going back tells the story again up to there. */
  const go = useCallback(async (i: number, back: boolean) => {
    const mine = ++run.current;
    const stopped = () => run.current !== mine;
    window.speechSynthesis?.cancel();
    closeDialogs();
    const s = STEPS[i];
    setAt(i);
    if (back) await replay(i + 1);
    else {
      const op = getOp(CODE)!;
      if (s.hear) {
        setBusy(true);
        if (sound) speak(() => s.hear!.text, s.hear.lang ?? 'en');
        await talk(s.hear.source, s.hear.text, stopped);
        if (stopped()) return;
        receive(op, s.hear);
        await s.then?.(op);
      } else await play(op, s);
    }
    setBusy(false);
    if (s.open) await press('.ctl-top', s.open, stopped);
    if (s.press) await press('.ctl-side', s.press, stopped);
  }, [sound]);

  const start = async () => { await setScene(); openOp(); void go(0, false); };
  const stop = useCallback((to: At) => { run.current++; window.speechSynthesis?.cancel(); closeDialogs(); setBusy(false); setAt(to); }, []);
  const next = useCallback(() => { if (typeof at !== 'number' || busy) return; if (at === STEPS.length - 1) stop('end'); else void go(at + 1, false); }, [at, busy, go, stop]);
  const back = useCallback(() => { if (typeof at === 'number' && at > 0) void go(at - 1, true); }, [at, go]);

  useEffect(() => {
    if (typeof at !== 'number') return;
    const key = (e: KeyboardEvent) => {
      if (!e.isTrusted) return; // ours, to close a dialog
      if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') back();
      else if (e.key === 'Escape') stop('off');
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [at, next, back, stop]);

  /** Leave the story for another part of the dashboard, by its own menu. */
  const visit = (title: string) => { stop('off'); document.querySelector<HTMLButtonElement>(`.sidebar [title="${title}"]`)?.click(); };

  if (!ready) return <p className="empty">Opening the demo…</p>;
  return (
    <div className={`in-demo${typeof at === 'number' ? ' dm-telling' : ''}`}>
      <CommandCentre key={shown} />
      {at === 'off' && <Dock start={() => void start()} />}
      {at === 'welcome' && (
        <Card title="See an event run by voice" label="Welcome">
          <p>Scaler Hackathon, one evening. Volunteers talk on ordinary walkie-talkies. You watch the AI hear them, correct a bad message, send the right team and close the job.</p>
          <p className="dm-small">About two minutes. No login. The events are made up, and nobody is really called.</p>
          <div className="dm-row">
            <button className="pbtn dark" autoFocus onClick={() => void start()}>Start the demo</button>
            <button className="pbtn soft" onClick={() => setAt('off')}>Look around myself</button>
          </div>
        </Card>
      )}
      {at === 'end' && (
        <Card title="That was one evening, run by voice" label="End of the demo">
          <p>Every radio message became a task, the right team went, and the job closed when they said so.</p>
          <a className="pbtn dark" href={CONTACT} target="_blank" rel="noreferrer">Contact our team to get it installed</a>
          <div className="dm-more">
            <button onClick={() => visit('Templates')}><b>Play another simulation</b><small>Hospital, police, fire, air base, oil rig, factory</small></button>
            <button onClick={() => stop('off')}><b>Look at this event</b><small>Its map, tasks, teams and report</small></button>
            <button onClick={() => void start()}><b>Watch it again</b><small>From the first message</small></button>
          </div>
        </Card>
      )}
      {typeof at === 'number' && <Guide i={at} busy={busy} sound={sound} setSound={setSound} next={next} back={back} stop={() => stop('off')} />}
    </div>
  );
}

function Card({ title, label, children }: { title: string; label: string; children: React.ReactNode }) {
  return (
    <div className="dm-mid"><section className="dm-card dm-big" role="dialog" aria-modal="true" aria-label={label}><h2>{title}</h2>{children}</section></div>
  );
}

// ---------- one step: a light on the part being explained, and a card beside it ----------

/** Follow an element as the page changes. */
function useBox(selector: string | undefined) {
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => {
    setBox(null);
    if (!selector) return;
    let frame = 0, last = '', moved = false;
    const look = () => {
      frame = requestAnimationFrame(look);
      const el = document.querySelector(selector);
      if (el && !moved) {
        moved = true;
        const small = window.innerWidth < 760, tall = el.getBoundingClientRect().height > window.innerHeight * 0.7;
        el.scrollIntoView({ block: small || tall ? 'start' : 'center', behavior: 'instant' });
        if (small && window.scrollY > 0) window.scrollBy({ top: -56, behavior: 'instant' });
      }
      const r = el?.getBoundingClientRect();
      const x = Math.max(6, (r?.left ?? 0) - 8), y = Math.max(6, (r?.top ?? 0) - 8);
      const b = r && { x, y, w: Math.min(innerWidth - 6, r.right + 8) - x, h: Math.min(innerHeight - 6, r.bottom + 8) - y };
      const key = JSON.stringify(b ?? null);
      if (key !== last) { last = key; setBox(b && b.w > 0 && b.h > 0 ? b : null); }
    };
    look();
    return () => cancelAnimationFrame(frame);
  }, [selector]);
  return box;
}

function place(box: Box | null, w: number, h: number): React.CSSProperties {
  const gap = 14, W = window.innerWidth, H = window.innerHeight;
  if (W < 760) return { left: 10, right: 10, bottom: 10, width: 'auto' };
  if (!box) return { left: (W - w) / 2, top: (H - h) / 2 };
  const along = (start: number, size: number, mine: number, all: number) => Math.max(gap, Math.min(all - mine - gap, start + size / 2 - mine / 2));
  if (W - box.x - box.w > w + gap * 2) return { left: box.x + box.w + gap, top: along(box.y, box.h, h, H) };
  if (box.x > w + gap * 2) return { left: box.x - w - gap, top: along(box.y, box.h, h, H) };
  if (H - box.y - box.h > h + gap * 2) return { left: along(box.x, box.w, w, W), top: box.y + box.h + gap };
  if (box.y > h + gap * 2) return { left: along(box.x, box.w, w, W), top: box.y - h - gap };
  return { right: gap * 2, bottom: gap * 2 };
}

function Guide({ i, busy, sound, setSound, next, back, stop }: { i: number; busy: boolean; sound: boolean; setSound: (on: boolean) => void; next: () => void; back: () => void; stop: () => void }) {
  const s = STEPS[i];
  const box = useBox(busy ? '.lp' : s.at);
  const card = useRef<HTMLElement>(null);
  const go = useRef<HTMLButtonElement>(null);
  const [size, setSize] = useState({ w: 380, h: 240 });
  useEffect(() => { if (card.current) setSize({ w: card.current.offsetWidth, h: card.current.offsetHeight }); }, [i, busy]);
  useEffect(() => { if (!busy) go.current?.focus({ preventScroll: true }); }, [i, busy]);
  return (
    <div className="dm">
      {box ? <div className="dm-light" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} /> : <div className="dm-dark" />}
      <section ref={card} className="dm-card" style={place(box, size.w, size.h)} role="dialog" aria-label={`Step ${i + 1} of ${STEPS.length}`} aria-live="polite">
        <div className="dm-top"><span>{i + 1} of {STEPS.length}</span><progress max={STEPS.length} value={i + 1} aria-hidden="true" /><button onClick={() => setSound(!sound)} aria-pressed={sound}>{sound ? 'Sound on' : 'Sound off'}</button><button onClick={stop}>Skip</button></div>
        <h2>{busy ? 'Listening to the radio…' : s.title}</h2>
        <p>{busy ? `${s.hear!.source} is talking. Watch the words appear.` : s.text}</p>
        <div className="dm-row">
          {i > 0 && <button className="pbtn soft small" onClick={back}>Back</button>}
          <button ref={go} className="pbtn dark small" disabled={busy} onClick={next}>{busy ? 'Listening…' : s.next ?? 'Next'}</button>
        </div>
      </section>
    </div>
  );
}

// ---------- when no story is playing ----------

function Dock({ start }: { start: () => void }) {
  return (
    <aside className="dm-dock" aria-label="Demo">
      <span>Demo with made-up events</span>
      <button className="pbtn soft small" onClick={start}>Guided demo</button>
      <a className="pbtn dark small" href={CONTACT} target="_blank" rel="noreferrer">Contact us to install it</a>
    </aside>
  );
}
