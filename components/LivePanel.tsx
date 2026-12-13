'use client';
// Live radio, opened from the dashboard's header: who is talking now, what each message
// changed, the band itself with the names of channels and radios, and a box to add an action.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Tags, Words } from '@/components/Heard';
import RadioScope from '@/components/RadioScope';
import { SimScope, useSimVoice } from '@/components/SimRadio';
import { understandText } from '@/lib/client';
import { placeName } from '@/lib/place';
import type { Listener, Transmission } from '@/lib/radio';
import type { Snapshot } from '@/lib/types';
import './live-panel.css';

const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** What a message did, in a few words. */
function effect(t: Transmission, snap: Snapshot): { cls: string; label: string; detail: string } {
  if (t.stage === 'failed') return { cls: 'bad', label: 'Not understood', detail: t.error ?? '' };
  if (t.stage === 'awaiting-text') return { cls: 'bad', label: 'Needs words', detail: 'Type what was said in the Recordings tab' };
  if (t.stage === 'unclear') return { cls: 'bad', label: 'Waiting for you', detail: 'Not clear enough to act on' };
  if (t.stage !== 'done') return { cls: 'busy', label: 'Reading…', detail: '' };
  const i = snap.incidents.find((x) => x.id === t.incidentId);
  const detail = i ? `${placeName(i)}${i.fields.heardAs ? ` (heard as “${i.fields.heardAs}”)` : ''} · ${i.title}` : '';
  if (t.outcome === 'resolved') return { cls: 'good', label: 'Resolved', detail };
  if (t.outcome === 'update') return { cls: 'busy', label: 'Updated', detail };
  // the same request again: which time this was
  const nth = i ? snap.reports.filter((r) => r.incidentId === i.id).findIndex((r) => r.clientId.split('+')[0] === `radio-${t.id}`) + 1 : 0;
  if (t.incidentId) return { cls: i?.priority === 1 ? 'bad' : 'warn', label: nth > 1 ? `Same request ×${nth}` : 'New action', detail };
  return { cls: '', label: 'Heard', detail: '' };
}

export type RadioFeed = { transmissions: Transmission[]; listener: Listener | null };

/** The newest recordings of an operation and who is talking, kept up to date. */
export function useRadioFeed(code: string) {
  const [feed, setFeed] = useState<RadioFeed | null>(null);
  const load = useCallback(async () => {
    const next = await fetch(`/api/radio/${code}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null), () => null);
    if (next) setFeed(next);
  }, [code]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stop = false;
    const again = async () => {
      await load();
      if (!stop) timer = setTimeout(again, 700); // after the answer, so slow ones never pile up
    };
    void again();
    return () => { stop = true; clearTimeout(timer); };
  }, [load]);
  return { feed, reload: load };
}

export default function LivePanel({ snap, feed, act }: { snap: Snapshot; feed: RadioFeed | null; act: (a: Record<string, unknown>) => Promise<void> }) {
  const { code } = snap;
  const [text, setText] = useState('');
  const [place, setPlace] = useState('');
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  async function add() {
    setBusy(true);
    const { fields } = await understandText(text);
    await act({
      type: 'say', clientId: `desk-${crypto.randomUUID()}`, from: 'Command', role: 'responder', unitId: null, gps: null,
      text: text.trim(), lang: 'en', kind: 'report', fields: place ? { ...fields, landmark: place } : fields,
    });
    setText('');
    setPlace('');
    setBusy(false);
  }

  const talking = feed?.listener?.channels.filter((c) => c.talking) ?? [];
  const recent = feed?.transmissions.slice(0, 8) ?? [];
  // a simulation has voices of its own, until somebody asks for the real radio
  const [real, setReal] = useState(false);
  const voice = useSimVoice(snap);
  const acted = !!snap.sim && !real;

  return (
    <section className="lp" id="live-radio" aria-label="Live radio">
      <div className="lp-said">
        {acted && voice.now && (
          <div className="lp-now" role="status"><small>Channel {voice.channel(voice.now)} · {voice.now.from} · talking now</small><p>{voice.now.text}</p></div>
        )}
        {acted && voice.said.filter((m) => m !== voice.now).slice(-8).reverse().map((m) => (
          <article key={m.id}>
            <header><span>Channel {voice.channel(m)} · {m.from}</span><time>{time(m.at)}</time></header>
            <p>{m.text}</p>
            {m.english && <p className="lp-en">{m.english}</p>}
          </article>
        ))}
        {acted && !voice.said.length && <p className="lp-quiet">Press Play and the radio conversation appears here.</p>}
        {!acted && talking.map((c) => (
          <div key={c.freqMhz} className="lp-now" role="status">
            <small>{c.name}{c.radio ? ` · ${c.radio}` : ''} · talking now</small>
            <p>{c.words ?? '…'}</p>
          </div>
        ))}
        {!acted && !talking.length && !recent.length && <p className="lp-quiet">{feed?.listener ? 'Quiet. Press talk on a walkie-talkie and the words appear here.' : 'No radio is connected to this operation yet.'}</p>}
        {!acted && recent.map((t) => {
          const e = effect(t, snap);
          return (
            <article key={t.id}>
              <header><span>{t.source}</span><time>{time(t.at)}</time></header>
              <p><Words t={t} /></p>
              {t.english && <p className="lp-en">{t.english}</p>}
              <div className={`lp-did ${e.cls && `is-${e.cls}`}`}>
                <Tags t={t} />
                {e.label !== 'Heard' && <b>{e.label}</b>}
                {e.detail && <span>{e.detail}</span>}
                {t.stage === 'done' && !t.incidentId && t.transcript && <button onClick={() => { setText(t.english ?? t.transcript!); box.current?.focus(); }}>Make it an action</button>}
              </div>
            </article>
          );
        })}
      </div>

      {acted
        ? <SimScope used={[...new Set(voice.said.map(voice.channel))]} on={voice.now ? voice.channel(voice.now) : null} real={() => setReal(true)} />
        : <RadioScope code={code} used={[...new Set(feed?.transmissions.map((t) => t.source.split(',')[0]) ?? [])]} />}

      <form className="lp-add" onSubmit={(e) => { e.preventDefault(); if (text.trim() && !busy) void add(); }}>
        <label htmlFor="lp-text">Add an action</label>
        <textarea id="lp-text" ref={box} rows={3} value={text} maxLength={500} placeholder="Main Stage needs two security guards" onChange={(e) => setText(e.target.value)} />
        <div>
          <select aria-label="Place" value={place} onChange={(e) => setPlace(e.target.value)}>
            <option value="">Place from the text</option>
            {snap.places.map((p) => <option key={p.name}>{p.name}</option>)}
          </select>
          <button className="pbtn dark small" disabled={busy || !text.trim()}>{busy ? 'Adding…' : 'Add'}</button>
        </div>
      </form>
    </section>
  );
}
