'use client';
// Live radio: a small screen for one operation. Which walkie-talkie channel is being
// used now, what is being said, and what each message changed on the dashboard.
import { useEffect, useRef, useState } from 'react';
import { useOp } from '@/lib/client';
import { placeName } from '@/lib/place';
import type { Listener, Transmission } from '@/lib/radio';
import type { OpSummary, Snapshot } from '@/lib/types';
import './live.css';

const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** What a message did, in a few words. */
function effect(t: Transmission, snap: Snapshot): { cls: string; label: string; detail: string } {
  if (t.stage === 'failed') return { cls: 'bad', label: 'Not understood', detail: t.error ?? '' };
  if (t.stage === 'awaiting-text') return { cls: 'bad', label: 'Needs words', detail: 'Type what was said in the dashboard' };
  if (t.stage !== 'done') return { cls: 'busy', label: 'Reading…', detail: '' };
  const i = snap.incidents.find((x) => x.id === t.incidentId);
  const detail = i ? `${placeName(i)} · ${i.title}` : '';
  if (t.outcome === 'resolved') return { cls: 'good', label: 'Resolved', detail };
  if (t.outcome === 'update') return { cls: 'busy', label: 'Updated', detail };
  if (t.incidentId) return { cls: i?.priority === 1 ? 'bad' : 'warn', label: i && i.reportIds.length > 1 ? 'Added to action' : 'New action', detail };
  return { cls: '', label: 'Heard', detail: 'Nothing to act on' };
}

export default function LivePage() {
  const [code, setCode] = useState<string | null>(null);
  const [ops, setOps] = useState<OpSummary[] | null>(null);
  useEffect(() => {
    const op = new URLSearchParams(window.location.search).get('op');
    if (op) setCode(op.toUpperCase());
    else fetch('/api/ops').then((r) => r.json()).then(setOps).catch(() => setOps([]));
  }, []);
  if (code) return <Live code={code} />;
  return (
    <main className="lv">
      <h1>Live radio</h1>
      {ops && (ops.length ? <p>Choose an operation.</p> : <p>No operations yet. <a href="/rescue">Create a zone</a> first.</p>)}
      <ul className="lv-ops">{ops?.map((o) => <li key={o.code}><a href={`/live?op=${o.code}`}>{o.name}<b>{o.code}</b></a></li>)}</ul>
    </main>
  );
}

function Live({ code }: { code: string }) {
  const { snap, status } = useOp(code, 1500);
  const [feed, setFeed] = useState<{ transmissions: Transmission[]; listener: Listener | null } | null>(null);
  const [lost, setLost] = useState(false);
  const [sound, setSound] = useState(false);
  const player = useRef<HTMLAudioElement>(null);
  const played = useRef<string | null>(null); // the newest recording already played or skipped

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stop = false;
    const load = async () => {
      try {
        const r = await fetch(`/api/radio/${code}`, { cache: 'no-store' });
        if (!r.ok) throw new Error();
        const next = await r.json();
        if (!stop) { setFeed(next); setLost(false); }
      } catch {
        if (!stop) setLost(true);
      }
      if (!stop) timer = setTimeout(load, 700); // after the answer, so slow ones never pile up
    };
    load();
    return () => { stop = true; clearTimeout(timer); };
  }, [code]);

  const list = feed?.transmissions ?? [];
  const newest = list[0]?.id ?? null;
  useEffect(() => {
    if (!newest || played.current === newest) return;
    played.current = newest;
    if (sound && player.current) {
      player.current.src = `/api/radio/${code}/${newest}?variant=raw`;
      player.current.play().catch(() => setSound(false));
    }
  }, [newest, sound, code]);

  if (status === 'missing') return <main className="lv"><h1>Live radio</h1><p>No operation with code <b>{code}</b>. <a href="/live">Choose another</a></p></main>;
  if (!snap || !feed) return <main className="lv"><p>Connecting…</p></main>;

  const channels = lost ? [] : feed.listener?.channels ?? [];
  const talking = channels.filter((c) => c.talking);
  const open = snap.incidents.filter((i) => i.status === 'open' && !i.dupOf).length;
  const resolved = snap.incidents.filter((i) => i.status === 'resolved' && !i.dupOf).length;
  const state = lost || status === 'offline' ? 'Server unreachable' : channels.length ? `Listening to ${channels.length} channels` : 'Radio listener not connected';

  return (
    <main className="lv">
      <header className="lv-top">
        <div>
          <h1>Live radio</h1>
          <p>{snap.name}</p>
        </div>
        <span className={`lv-state ${channels.length ? 'on' : ''}`} role="status">{state}</span>
      </header>

      <section className={`lv-air ${talking.length ? 'on' : ''}`} aria-live="polite">
        {talking.length ? talking.map((c) => (
          <div key={c.freqMhz}>
            <small>{c.name} · {c.freqMhz.toFixed(3)} MHz{c.radio ? ` · ${c.radio}` : ''}</small>
            <p>{c.words ?? 'Someone is talking…'}</p>
          </div>
        )) : <p className="lv-quiet">{channels.length ? 'Quiet. Press talk on a walkie-talkie.' : 'Plug in the USB dongle and start the listener.'}</p>}
      </section>

      {channels.length > 0 && (
        <ul className="lv-ch" aria-label="Channels">
          {channels.map((c) => (
            <li key={c.freqMhz} className={c.talking ? 'on' : ''}><b>{c.name.replace(/^Channel /, 'CH ')}</b><small>{c.freqMhz.toFixed(3)}</small></li>
          ))}
        </ul>
      )}

      <div className="lv-bar">
        <span><b>{open}</b> open</span>
        <span><b>{resolved}</b> resolved</span>
        <span><b>{list.length}</b> messages</span>
        <button className="pbtn soft small" aria-pressed={sound} onClick={() => setSound(!sound)}>{sound ? 'Sound on' : 'Play messages aloud'}</button>
        <a className="pbtn dark small" href={`/rescue?op=${code}`}>Dashboard</a>
      </div>

      <ol className="lv-log">
        {list.map((t) => {
          const e = effect(t, snap);
          return (
            <li key={t.id}>
              <header><b>{t.source}</b><time>{time(t.at)}</time></header>
              <p>{t.transcript ?? '…'}</p>
              {t.english && <p className="lv-en">{t.english}</p>}
              <div className={`lv-did ${e.cls}`}><b>{e.label}</b>{e.detail && <span>{e.detail}</span>}</div>
            </li>
          );
        })}
      </ol>
      <audio ref={player} hidden />
    </main>
  );
}
