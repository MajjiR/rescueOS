'use client';
// The voice graph of a simulation: the same picture as the real band, with a made-up signal on
// the speaker's channel for as long as the scripted line lasts. Marked as simulated.
import { inDemo } from '@/lib/demo/mode';
import { useEffect, useRef, useState } from 'react';
import { useScope } from '@/components/RadioScope';
import type { Message, Snapshot } from '@/lib/types';

const BINS = 512;
const CHANNELS = 10;
const where = (channel: number) => (channel - 0.5) / CHANNELS; // across the band, 0 to 1

const spoken = (snap: Snapshot) => snap.messages.filter((m) => m.simulated && (m.kind === 'report' || m.kind === 'talk'));

/** Who has spoken so far, each on a channel of their own, and who is speaking right now. */
export function useSimVoice(snap: Snapshot) {
  const said = spoken(snap);
  const people = [...new Set(said.map((m) => m.from))];
  const channel = (m: Message) => (people.indexOf(m.from) % CHANNELS) + 1;
  const last = said.at(-1);
  const [talking, setTalking] = useState<string | null>(null);
  const opened = useRef(last?.id); // the newest line when this page was opened
  const speed = snap.sim?.speed ?? 1;
  useEffect(() => {
    if (!last?.id) return;
    if (last.id === opened.current && Date.now() - last.at > 4000) return; // said before this page was opened
    setTalking(last.id);
    const t = setTimeout(() => setTalking(null), Math.max(1500, 4500 / speed));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last?.id]);
  return { said, channel, now: last && talking === last.id ? last : null };
}

export function SimScope({ used, on, real }: { used: number[]; on: number | null; real: () => void }) {
  const { line, fall, paint } = useScope();
  const speaking = useRef(on);
  useEffect(() => { speaking.current = on; }, [on]);
  const draw = useRef(paint);
  useEffect(() => { draw.current = paint; });
  useEffect(() => {
    const t = setInterval(() => {
      const c = speaking.current;
      const voice = 48 + Math.random() * 26; // louder and softer, as speech is
      const bins = Uint8Array.from({ length: BINS }, (_, i) => {
        const off = c === null ? Infinity : i - where(c) * BINS;
        return 60 + Math.random() * 7 + voice * Math.exp(-(off * off) / 14);
      });
      draw.current(bins);
    }, 125);
    return () => clearInterval(t);
  }, []);
  return (
    <section className="rs" aria-label="Simulated signal">
      <div className="rs-plot">
        <canvas ref={line} className="rs-line" aria-hidden="true" />
        <canvas ref={fall} className="rs-fall" role="img" aria-label="Simulated signal on each channel over the last 20 seconds" />
        {used.map((c) => <i key={c} className={c === on ? 'on' : ''} style={{ left: `${where(c) * 100}%` }} title={`Channel ${c}`}><span>{c}</span></i>)}
      </div>
      <div className="rs-bar">
        <span>{on ? `Channel ${on} is talking` : 'Nobody is talking'} · simulated signal</span>
        {!inDemo() && <button className="pbtn soft small" onClick={real}>Show real radio</button>}
      </div>
    </section>
  );
}
