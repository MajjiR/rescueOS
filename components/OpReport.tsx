'use client';
// The one-page report of an operation, made on request. Printing it gives a PDF.
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { at, spell, type ReportFacts, type ReportWords } from '@/lib/report';
import './op-report.css';

const ROWS = 10; // with this many the report still prints on one page

export default function OpReport({ code, close }: { code: string; close: () => void }) {
  const [data, setData] = useState<{ facts: ReportFacts; words: ReportWords } | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setData(null);
    setFailed(false);
    fetch(`/api/ops/${code}/report`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : Promise.reject())).then(setData).catch(() => setFailed(true));
  }, [code]);
  useEffect(load, [load]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.body.classList.add('rp-open');
    window.addEventListener('keydown', key);
    return () => { document.body.classList.remove('rp-open'); window.removeEventListener('keydown', key); };
  }, [close]);

  const f = data?.facts;
  const open = f?.actions.filter((a) => a.status === 'open').length ?? 0;
  return createPortal(
    <div className="rp" role="dialog" aria-modal="true" aria-label="Operation report">
      <div className="rp-bar">
        <button className="pbtn soft small" onClick={close}>Close</button>
        <span />
        <button className="pbtn soft small" disabled={!data && !failed} onClick={load}>Write again</button>
        <button className="pbtn dark small" disabled={!data} onClick={() => window.print()}>Print or save as PDF</button>
      </div>
      <article className="rp-page">
        {failed && <p>The report could not be made. Check the connection, then press Write again.</p>}
        {!data && !failed && <p role="status">Writing the report. This takes a few seconds.</p>}
        {data && f && (
          <>
            <header>
              <small>{f.name} · {f.code}</small>
              <h1>{data.words.headline}</h1>
              <small>{new Date(f.from).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })}, {at(f.from)} to {at(f.to)} ({spell(f.to - f.from)})</small>
            </header>
            <p className="rp-sum">{data.words.summary}</p>
            <dl>
              <div><dt>Actions</dt><dd>{f.actions.length}</dd></div>
              <div><dt>Resolved</dt><dd>{f.actions.length - open}</dd></div>
              <div><dt>Still open</dt><dd>{open}</dd></div>
              <div><dt>First response, average</dt><dd>{f.firstResponseMs != null ? spell(f.firstResponseMs) : 'None'}</dd></div>
              <div><dt>Time to resolve, average</dt><dd>{f.resolveMs != null ? spell(f.resolveMs) : 'None'}</dd></div>
              <div><dt>Messages</dt><dd>{f.messages}</dd></div>
            </dl>
            {data.words.attention.length > 0 && <section><h2>Needs attention</h2><ul>{data.words.attention.map((x) => <li key={x}>{x}</li>)}</ul></section>}
            {f.actions.length > 0 && (
              <section>
                <h2>Actions</h2>
                <div className="rp-table">
                  <table>
                    <thead><tr><th>Asked</th><th>Action</th><th>Place</th><th>Response</th><th>Resolved</th><th>Took</th></tr></thead>
                    <tbody>
                      {f.actions.slice(0, ROWS).map((a, i) => (
                        <tr key={i}>
                          <td>{at(a.askedAt)}</td>
                          <td><b>{a.title}</b><small>{a.askedBy}{a.sent.length ? ` · sent ${a.sent.join(', ')}` : ''}</small></td>
                          <td>{a.place}</td>
                          <td>{a.respondedAt ? spell(a.respondedAt - a.askedAt) : 'None'}</td>
                          <td>{a.resolvedAt ? at(a.resolvedAt) : <b className="rp-open-tag">Open</b>}</td>
                          <td>{spell((a.resolvedAt ?? f.madeAt) - a.askedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {f.actions.length > ROWS && <small>And {f.actions.length - ROWS} more.</small>}
              </section>
            )}
            {f.timeline.length > 0 && (
              <section>
                <h2>Timeline</h2>
                <ol>{f.timeline.slice(-ROWS).map((t, i) => <li key={i}><time>{at(t.at, true)}</time><span>{t.what}</span><small>{t.who}</small></li>)}</ol>
                {f.timeline.length > ROWS && <small>The last {ROWS} of {f.timeline.length} events.</small>}
              </section>
            )}
            <footer>Made {at(f.madeAt)} by VoiceLink OS. Times and counts come from the record. {data.words.by === 'sarvam' ? 'Summary written by Sarvam AI; check it before sharing.' : 'Summary written without AI.'}</footer>
          </>
        )}
      </article>
    </div>,
    document.body,
  );
}
