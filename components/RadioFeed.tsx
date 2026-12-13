'use client';
// Radio tab: every walkie-talkie recording, newest first. Each shows what was
// said and what was understood; the audio, cleaning figures and pipeline steps
// are one click away.
import { Tags, Words } from '@/components/Heard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { needText } from '@/lib/phrases';
import { GlassBadge, type GlassBadgeTone } from '@/components/glassyui/glass-badge';
import type { Listener, Transmission } from '@/lib/radio';

type Feed = { transmissions: Transmission[]; listener: Listener | null; audioService: boolean; transcription: 'sarvam' | 'none' };

const STEPS = ['Received', 'Cleaned', 'Transcribed', 'Understood', 'Filed'] as const;

/** Steps complete (0 to 5), and whether the recording is stopped on the next one. */
function progress(t: Transmission): { done: number; stuck: boolean } {
  if (t.stage === 'failed') return { done: t.transcript ? 3 : t.clean.status === 'pending' ? 1 : 2, stuck: true };
  if (t.stage === 'cleaning') return { done: 1, stuck: false };
  if (t.stage === 'transcribing') return { done: 2, stuck: false };
  if (t.stage === 'awaiting-text') return { done: 2, stuck: true };
  if (t.stage === 'understanding') return { done: 3, stuck: false };
  return { done: t.incidentId ? 5 : 4, stuck: false };
}

const TONE: Record<string, GlassBadgeTone> = { good: 'green', bad: 'red', warn: 'orange', live: 'blue', mute: 'neutral' };

const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export default function RadioFeed({ code }: { code: string }) {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/radio/${code}`, { cache: 'no-store' });
      if (r.ok) setFeed(await r.json());
    } catch {
      /* the next poll tries again */
    }
  }, [code]);

  useEffect(() => {
    load();
    const t = setInterval(load, 1500);
    return () => clearInterval(t);
  }, [load]);

  async function upload(f: File) {
    setSending(true);
    setErr('');
    try {
      const r = await fetch(`/api/radio/${code}`, { method: 'POST', headers: { 'content-type': f.type || 'application/octet-stream', 'x-source': 'Test recording' }, body: f });
      if (!r.ok) setErr(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? 'Upload failed');
      await load();
    } catch {
      setErr('Could not reach the server.');
    }
    setSending(false);
  }

  const list = feed?.transmissions ?? [];
  const issues: string[] = [];
  const listener = feed?.listener ?? null;
  // the listener cleans and transcribes by itself
  if (feed && !listener && !feed.audioService) issues.push('Audio cleaning is offline. Recordings are used as received.');
  if (feed && !listener && feed.transcription === 'none') issues.push('No speech engine is set up. Type what was said for each recording.');

  return (
    <div className="rf">
      <div className="rf-head">
        <div className="rf-sys">
          {listener ? (
            <><span className="dot2 ok" />Live on {listener.channels.length} {listener.channels.length === 1 ? 'channel' : 'channels'}</>
          ) : (
            <>
              <span className={`dot2 ${feed?.audioService ? 'ok' : 'off'}`} />Cleaning
              <span className={`dot2 ${feed?.transcription === 'sarvam' ? 'ok' : 'off'}`} />Speech
            </>
          )}
        </div>
        <input ref={file} type="file" accept="audio/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
        <button className="pbtn soft small" disabled={sending} onClick={() => file.current?.click()}>{sending ? 'Sending…' : 'Test recording'}</button>
      </div>
      {listener?.channels.filter((c) => c.talking).map((c) => (
        <div key={c.freqMhz} className="rf-talk" role="status">
          <b>{c.name}</b> {c.radio && <span>{c.radio}</span>} <small>Talking now</small>
          {c.words && <p>{c.words}</p>}
        </div>
      ))}
      {issues.map((s) => <p key={s} className="rf-note">{s}</p>)}
      {err && <p className="rf-note bad">{err}</p>}

      {list.length === 0 ? (
        <div className="rf-empty">
          <div className="rf-pulse" />
          <b>Listening for the radio</b>
          <p>To connect the walkie-talkies, open the listener&apos;s Radio setup and enter this page&apos;s address and the code <b className="rf-code">{code}</b>.</p>
        </div>
      ) : (
        list.map((t) => <Tx key={t.id} t={t} code={code} reload={load} />)
      )}
    </div>
  );
}

function Tx({ t, code, reload }: { t: Transmission; code: string; reload: () => void }) {
  const p = progress(t);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const rep = t.clean.report;
  const working = ['cleaning', 'transcribing', 'understanding'].includes(t.stage);
  const f = t.fields;

  async function submit() {
    setBusy(true);
    await fetch(`/api/radio/${code}/${t.id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) });
    setBusy(false);
    reload();
  }

  const status =
    t.stage === 'failed' ? { cls: 'bad', label: 'Failed' }
    : t.stage === 'awaiting-text' ? { cls: 'warn', label: 'Needs words' }
    : t.stage === 'unclear' ? { cls: 'warn', label: 'Not clear' }
    : working ? { cls: 'live', label: STEPS[p.done] ?? 'Working' }
    : t.outcome === 'resolved' ? { cls: 'good', label: 'Resolved it' }
    : t.outcome === 'update' ? { cls: 'mute', label: 'Update' }
    : t.incidentId ? { cls: 'live', label: 'New action' }
    : { cls: 'mute', label: 'Heard · no action' };

  return (
    <article className={`rx ${status.cls}`}>
      <header>
        <span className="rx-src">{t.source}</span>
        <small>{time(t.at)}</small>
        <span className="grow" />
        <GlassBadge tone={TONE[status.cls]}>{status.label}</GlassBadge>
      </header>

      {t.transcript ? (
        <p className="rx-words">“<Words t={t} />”</p>
      ) : t.stage === 'awaiting-text' ? (
        <form className="rx-type" onSubmit={(e) => { e.preventDefault(); if (text.trim()) submit(); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Listen, then type what was said" aria-label="What was said" />
          <button className="pbtn dark small" disabled={busy || !text.trim()}>Use</button>
        </form>
      ) : working ? (
        <p className="rx-wait"><i /><i /><i /></p>
      ) : null}

      {t.english && <p className="rx-en">{t.english}</p>}

      <Tags t={t} />
      {f && t.isReport && t.stage === 'done' && (
        <div className="rx-chips">
          {f.landmark && <span className="chip">{f.landmark}</span>}
          {f.people != null && <span className="chip">{f.people} people</span>}
          {f.critical != null && <span className="chip u-critical">{f.critical} critical</span>}
          {f.needs.map((n) => <span key={n} className="chip need">{needText(n, f.qty[n], 'en')}</span>)}
          <span className={`chip u-${f.urgency}`}>{f.urgency}</span>
        </div>
      )}
      {f && t.isReport && t.stage === 'done' && <p className="rx-check">Read by {t.understoodBy === 'openai' ? 'OpenAI' : 'keyword rules'}. Check before dispatching.</p>}
      {t.error && <p className="rx-err">{t.error}</p>}

      <details className="rx-more">
        <summary>Audio and pipeline</summary>
        <ol className="rx-steps">
          {STEPS.map((s, i) => {
            const skipped = i === 1 && p.done > 1 && t.clean.status !== 'done';
            return <li key={s} className={skipped ? 'skip' : i < p.done ? 'done' : i === p.done ? (p.stuck ? 'stuck' : 'now') : ''}>{skipped ? 'Not cleaned' : s}</li>;
          })}
        </ol>
        <div className="rx-audio">
          <label><small>As received</small><audio controls preload="none" src={`/api/radio/${code}/${t.id}?variant=raw`} /></label>
          {t.clean.status === 'done'
            ? <label><small>Cleaned</small><audio controls preload="none" src={`/api/radio/${code}/${t.id}?variant=clean`} /></label>
            : <small className="rx-na">{t.clean.error ?? 'Cleaning…'}</small>}
        </div>
        {rep && (
          <p className="rx-metrics">
            Signal to noise <b>{rep.snr_in_db.toFixed(0)} → {rep.snr_out_db.toFixed(0)} dB</b> · length {rep.duration_in_s.toFixed(1)} → {rep.duration_out_s.toFixed(1)} s
          </p>
        )}
        <small>{(t.bytes / 1024).toFixed(0)} KB{t.transcriptBy ? ` · words ${{ typed: 'typed by the officer', sarvam: 'heard by Sarvam', listener: 'from the radio listener' }[t.transcriptBy]}` : ''}</small>
      </details>
    </article>
  );
}
