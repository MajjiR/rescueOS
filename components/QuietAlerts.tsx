'use client';
// Teams that have gone silent. Shown above everything, with a tone, until they are heard from.
import { useEffect, useRef, useState } from 'react';
import { placeName } from '@/lib/place';
import { clock, type Watch } from '@/lib/watch';

const EVERY_MS = 15_000;

function beep(ctx: AudioContext) {
  for (const [i, hz] of [880, 660].entries()) {
    const tone = ctx.createOscillator(), level = ctx.createGain();
    const t = ctx.currentTime + i * 0.22;
    tone.frequency.value = hz;
    level.gain.setValueAtTime(0.18, t);
    level.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    tone.connect(level).connect(ctx.destination);
    tone.start(t);
    tone.stop(t + 0.21);
  }
}

export default function QuietAlerts({ late, heard }: { late: Watch[]; heard: (incidentId: string) => void }) {
  const [muted, setMuted] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const key = late.map((w) => w.inc.id).sort().join(' ');
  // browsers allow sound only after a click, so get ready on the first one
  useEffect(() => {
    const ready = () => { audio.current ??= new AudioContext(); void audio.current.resume(); };
    window.addEventListener('pointerdown', ready);
    return () => { window.removeEventListener('pointerdown', ready); void audio.current?.close(); audio.current = null; };
  }, []);
  useEffect(() => {
    if (!key || muted) return;
    const ring = () => { if (audio.current?.state === 'running') beep(audio.current); };
    ring();
    const t = setInterval(ring, EVERY_MS);
    return () => clearInterval(t);
  }, [key, muted]);

  if (!late.length) return null;
  return (
    <section className="qa" role="alert">
      {late.slice(0, 3).map((w) => (
        <div key={w.inc.id}>
          <p><b>No word from {w.who} for {clock(w.silentMs)}</b> {w.inc.title}, {placeName(w.inc)}. Call them on the radio now.</p>
          <button className="pbtn small" onClick={() => heard(w.inc.id)}>Heard from them</button>
        </div>
      ))}
      <div>
        {late.length > 3 ? <p>And {late.length - 3} more.</p> : <span />}
        <button className="qa-mute" onClick={() => setMuted(!muted)}>{muted ? 'Turn sound on' : 'Mute sound'}</button>
      </div>
    </section>
  );
}
