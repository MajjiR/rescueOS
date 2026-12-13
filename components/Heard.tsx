'use client';
// How a radio message was heard: its tag, the words that were probably misheard, and the
// messages that are too unclear to act on until somebody has checked them.
import { useState } from 'react';
import type { Transmission } from '@/lib/radio';
import { TAGS } from '@/lib/tags';
import type { Reading } from '@/lib/types';
import './heard.css';

const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Cut a text at the doubtful words, so each can be marked where it stands. */
function pieces(text: string, doubtful: Reading['doubtful']) {
  const out: { text: string; maybe?: string[] }[] = [];
  let rest = text;
  while (rest) {
    const low = rest.toLowerCase();
    const next = doubtful.map((d) => ({ d, at: low.indexOf(d.heard.toLowerCase()) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at || b.d.heard.length - a.d.heard.length)[0];
    if (!next) { out.push({ text: rest }); break; }
    if (next.at) out.push({ text: rest.slice(0, next.at) });
    const end = next.at + next.d.heard.length;
    out.push({ text: rest.slice(next.at, end), maybe: next.d.maybe });
    rest = rest.slice(end);
  }
  return out;
}

export function Words({ t }: { t: Transmission }) {
  return (
    <>
      {pieces(t.transcript ?? '…', t.reading?.doubtful ?? []).map((p, i) =>
        p.maybe ? <mark key={i} className="h-word" title={p.maybe.length ? `Maybe: ${p.maybe.join(', ')}` : 'Probably misheard'}>{p.text}</mark> : p.text)}
    </>
  );
}

/** "Emergency · medical", and how sure the AI is when it is not fully sure. */
export function Tags({ t }: { t: Transmission }) {
  const r = t.reading;
  if (!r) return null;
  return (
    <span className="h-tags">
      <span className={`h-tag t-${r.tag}`}>{TAGS[r.tag]}{r.topic ? ` · ${r.topic}` : ''}</span>
      {(r.confidence === 'low' || (r.confidence === 'medium' && r.doubtful.length > 0)) && <span className={`h-sure is-${r.confidence}`}>{r.confidence === 'low' ? 'Low confidence' : 'Some words unsure'}</span>}
    </span>
  );
}

/** Messages waiting for a person. Nothing was filed for them. */
export function Unclear({ list, code, reload }: { list: Transmission[]; code: string; reload: () => void }) {
  const waiting = list.filter((t) => t.stage === 'unclear');
  if (!waiting.length) return null;
  return (
    <section className="uc" aria-label="Messages that were not clear">
      {waiting.slice(0, 3).map((t) => <Check key={t.id} t={t} code={code} reload={reload} />)}
      {waiting.length > 3 && <p>And {waiting.length - 3} more.</p>}
    </section>
  );
}

function Check({ t, code, reload }: { t: Transmission; code: string; reload: () => void }) {
  const r = t.reading!;
  const [text, setText] = useState(r.likely ?? '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    setFailed(false);
    const ok = await fetch(`/api/radio/${code}/${t.id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((x) => x.ok || x.status === 409, () => false);
    setBusy(false);
    setFailed(!ok);
    reload();
  }

  return (
    <article className={r.tag === 'emergency' ? 'is-emergency' : ''} role="alert">
      <header>
        <b>{r.tag === 'emergency' ? 'May be an emergency, but not clear' : 'Not clear, nothing was done'}</b>
        <Tags t={t} />
        <small>{t.source}, {time(t.at)}</small>
      </header>
      <p className="uc-words"><Words t={t} /></p>
      {t.english && <p className="uc-en">{t.english}</p>}
      {r.doubtful.length > 0 && (
        <ul>
          {r.doubtful.map((d) => <li key={d.heard}><mark className="h-word">{d.heard}</mark> {d.maybe.length ? <>may be <b>{d.maybe.join(' or ')}</b></> : 'could not be made out'}</li>)}
        </ul>
      )}
      {r.sayAgain && <p className="uc-ask">Say on the radio: <b>{r.sayAgain}</b></p>}
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim() && !busy) void send({ text }); }}>
        <audio controls preload="none" src={`/api/radio/${code}/${t.id}?variant=raw`} aria-label="The recording" />
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Listen, then type what was said" aria-label="What was said" />
        <button className="pbtn dark small" disabled={busy || !text.trim()}>{busy ? 'Reading…' : 'This is right'}</button>
        <button type="button" className="pbtn soft small" disabled={busy} onClick={() => void send({ ignore: true })}>Dismiss</button>
      </form>
      {failed && <p role="status">That did not go through. Try again.</p>}
    </article>
  );
}
