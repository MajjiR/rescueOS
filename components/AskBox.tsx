'use client';
// The officer asks a question about the operation, typed or spoken, and hears the answer.
// Answers come from the live snapshot by keyword matching (lib/answers.ts): no network, no AI.
import { useEffect, useRef, useState } from 'react';
import { answer, EXAMPLE_QUESTIONS } from '@/lib/answers';
import { listen, speak, sttSupported, type Listening } from '@/lib/speech';
import type { Snapshot } from '@/lib/types';

export default function AskBox({ snap }: { snap: Snapshot }) {
  const [text, setText] = useState('');
  const [hearing, setHearing] = useState(false);
  const [last, setLast] = useState<{ q: string; a: string } | null>(null);
  const session = useRef<Listening | null>(null);
  const [canListen, setCanListen] = useState(false);
  useEffect(() => setCanListen(sttSupported()), []);

  // A spoken question finishes after the button is released: answer from the newest picture.
  const latest = useRef(snap);
  useEffect(() => {
    latest.current = snap;
  });

  const ask = (question: string) => {
    const q = question.trim();
    setText('');
    if (!q) return;
    const a = answer(q, latest.current);
    setLast({ q, a });
    speak(() => a, 'en');
  };
  const holdStart = () => {
    setHearing(true);
    session.current = listen('en', { hold: true, onInterim: setText, onDone: (t) => { setHearing(false); ask(t); } });
  };

  return (
    <div className="ask">
      <form className="say" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about this operation…" aria-label="Question about this operation" />
        {canListen && (
          <button type="button" className={`pbtn small ${hearing ? 'dark' : 'soft'}`} onPointerDown={holdStart} onPointerUp={() => session.current?.stop()}>Hold to speak</button>
        )}
        <button className="pbtn dark small">Ask</button>
      </form>
      <div className="ask-examples">
        {EXAMPLE_QUESTIONS.map((q) => (
          <button key={q} type="button" className="ask-pill" onClick={() => ask(q)}>{q}</button>
        ))}
      </div>
      {last && (
        <div className="ask-answer" aria-live="polite">
          <small>{last.q}</small>
          <p>{last.a}</p>
        </div>
      )}
    </div>
  );
}
