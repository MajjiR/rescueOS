'use client';
// The officer asks about the operation or tells the AI what to do, typed or spoken, and hears the
// answer. What was changed is listed from what the server really did, not from what the AI says.
// Without the AI, questions are still answered from the live snapshot by keyword (lib/answers.ts).
import { useEffect, useRef, useState } from 'react';
import { answer } from '@/lib/answers';
import { listen, speak, sttSupported, type Listening } from '@/lib/speech';
import type { Snapshot } from '@/lib/types';

const EXAMPLES = ['What needs attention first?', 'Send a free team to the most urgent one', 'Which teams are free?', 'Alert me after 1 minute of silence'];

type Turn = { q: string; a: string; done: string[]; failed: string[]; plain: boolean };

export default function AskBox({ snap, refresh }: { snap: Snapshot; refresh: () => void }) {
  const [text, setText] = useState('');
  const [hearing, setHearing] = useState(false);
  const [asking, setAsking] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const session = useRef<Listening | null>(null);
  const [canListen, setCanListen] = useState(false);
  useEffect(() => setCanListen(sttSupported()), []);

  // A spoken question finishes after the button is released: answer from the newest picture.
  const latest = useRef(snap);
  useEffect(() => {
    latest.current = snap;
  });

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || asking) return;
    setText('');
    setAsking(q);
    const r: { reply: string | null; done: string[]; failed: string[] } | null = await fetch(`/api/ops/${snap.code}/ai`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: q }),
    }).then((x) => (x.ok ? x.json() : null), () => null);
    const a = r?.reply ?? answer(q, latest.current);
    setTurns((t) => [{ q, a, done: r?.done ?? [], failed: r?.failed ?? [], plain: !r?.reply }, ...t].slice(0, 6));
    setAsking('');
    refresh();
    speak(() => a, 'en');
  };
  const holdStart = () => {
    setHearing(true);
    session.current = listen('en', { hold: true, onInterim: setText, onDone: (t) => { setHearing(false); void ask(t); } });
  };

  return (
    <div className="ask">
      <form className="say" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Ask, or say what to do…" aria-label="Ask the AI or tell it what to do" />
        {canListen && (
          <button type="button" className={`pbtn small ${hearing ? 'dark' : 'soft'}`} onPointerDown={holdStart} onPointerUp={() => session.current?.stop()}>Hold to speak</button>
        )}
        <button className="pbtn dark small" disabled={!!asking || !text.trim()}>Send</button>
      </form>
      <div className="ask-examples">
        {EXAMPLES.map((q) => (
          <button key={q} type="button" className="ask-pill" disabled={!!asking} onClick={() => void ask(q)}>{q}</button>
        ))}
      </div>
      <div aria-live="polite">
        {asking && <div className="ask-answer"><small>{asking}</small><p>Thinking…</p></div>}
        {turns.map((t, i) => (
          <div key={turns.length - i} className="ask-answer">
            <small>{t.q}</small>
            <p>{t.a}</p>
            {t.done.map((d) => <p key={d} className="ask-done">{d}</p>)}
            {t.failed.map((d) => <p key={d} className="ask-failed">{d}</p>)}
            {t.plain && <small>Answered without AI. Nothing was changed.</small>}
          </div>
        ))}
      </div>
    </div>
  );
}
