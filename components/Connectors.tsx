'use client';
// Connectors: how an operation reaches people outside the dashboard. A Telegram bot that
// anybody can follow with /start, and an Excel sheet with the times and evaluation of every task.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { inDemo } from '@/lib/demo/mode';
import { evaluate } from '@/lib/excel';
import { at, reportFacts, spell } from '@/lib/report';
import type { Snapshot } from '@/lib/types';
import './connectors.css';

type Note = { text: string; bad?: boolean } | null;

const TRIGGERS = [
  ['An urgent request', 'Priority 1 or 2, always sent. For the rest, the AI decides.'],
  ['A team goes quiet', 'Nobody has heard from them for too long.'],
  ['A task is closed', 'Who closed it and how long it took.'],
];

async function download(code: string) {
  const r = await fetch(`/api/ops/${code}/excel`, { cache: 'no-store' });
  if (!r.ok) throw new Error('The sheet could not be made. Check the connection and try again.');
  const url = URL.createObjectURL(await r.blob());
  const name = decodeURIComponent(r.headers.get('content-disposition')?.split("''")[1] ?? `${code}.xlsx`);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export default function Connectors({ snap, refresh, close }: { snap: Snapshot; refresh: () => void; close: () => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ telegram: Note; excel: Note }>({ telegram: null, excel: null });
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.body.classList.add('ax-open');
    window.addEventListener('keydown', key);
    return () => { document.body.classList.remove('ax-open'); window.removeEventListener('keydown', key); };
  }, [close]);

  const run = async (where: 'telegram' | 'excel', job: () => Promise<string | null>) => {
    setBusy(true);
    setNote({ telegram: null, excel: null });
    const said: Note = await job().then((text) => (text ? { text } : null), (e: Error) => ({ text: e.message, bad: true }));
    setNote({ telegram: null, excel: null, [where]: said });
    setBusy(false);
    refresh();
  };
  const telegram = async (body: object) => {
    const r = await fetch(`/api/ops/${snap.code}/telegram`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = (await r.json().catch(() => null)) as { error?: string; sent?: number } | null;
    if (!r.ok) throw new Error(j?.error ?? 'The server could not be reached.');
    return j?.sent ? `Sent to ${j.sent} ${j.sent === 1 ? 'follower' : 'followers'}.` : null;
  };

  const t = snap.telegram, demo = inDemo();
  const facts = reportFacts(snap, snap.now);
  const rows = facts.actions.slice(-5).reverse();
  return createPortal(
    <div className="ax-back" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="ax" role="dialog" aria-modal="true" aria-labelledby="ax-title">
        <header>
          <h2 id="ax-title">Connectors</h2>
          <button className="pbtn soft small" autoFocus onClick={close}>Close</button>
        </header>
        <div className="ax-body">
          <section aria-labelledby="ax-tg">
            <div className="ax-h">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className="ax-mark tg" aria-hidden="true"><img src="/logos/telegram.svg" alt="" width={20} height={20} /></span>
              <h3 id="ax-tg">Telegram</h3>
              {t.ready && <label className="ax-switch"><input type="checkbox" role="switch" checked={t.on} disabled={busy} onChange={() => void run('telegram', () => telegram({ on: !t.on }))} aria-label="Send Telegram messages" /><i /></label>}
            </div>
            <p>Anyone opens the bot, types <b>/start</b>, and gets a message when something important happens.</p>
            <ul className="ax-list">{TRIGGERS.map(([what, how]) => <li key={what}><b>{what}</b><small>{how}</small></li>)}</ul>
            {demo && <p className="ax-box">This public demo sends nothing. The bot runs with the installed app.</p>}
            {!demo && !t.ready && (
              <div className="ax-box">
                <b>Set it up once</b>
                <ol>
                  <li>In Telegram, open <a href="https://t.me/BotFather" target="_blank" rel="noreferrer">BotFather</a> and send <code>/newbot</code>. It asks for a name and gives you a token.</li>
                  <li>Put the token in the file <code>.env</code>, as <code>TELEGRAM_BOT_TOKEN=</code></li>
                  <li>Restart the app. The switch appears here.</li>
                </ol>
              </div>
            )}
            {t.ready && t.on && (
              <div className="ax-box">
                {t.error ? <p className="ax-bad" role="alert">{t.error}</p>
                  : t.bot ? <p>Share this link: <a href={`https://t.me/${t.bot}?start=${snap.code}`} target="_blank" rel="noreferrer">t.me/{t.bot}</a></p>
                    : <p role="status">Connecting to Telegram…</p>}
                <p><b>{t.followers}</b> {t.followers === 1 ? 'person follows' : 'people follow'}. Keep this dashboard open: it is what watches for news.</p>
                <button className="pbtn soft small" disabled={busy || !t.followers} onClick={() => void run('telegram', () => telegram({ send: 'test' }))}>Send a test</button>
              </div>
            )}
            {t.ready && t.last && <div className="ax-last"><small>Last message, {at(t.last.at)}, sent to {t.last.sent}</small><blockquote>{t.last.text}</blockquote>{t.last.error && <p className="ax-bad">{t.last.error}</p>}</div>}
            {note.telegram && <p className={note.telegram.bad ? 'ax-bad' : 'ax-ok'} role="status">{note.telegram.text}</p>}
          </section>
          <section aria-labelledby="ax-xl">
            <div className="ax-h"><span className="ax-mark xl" aria-hidden="true">X</span><h3 id="ax-xl">Excel sheet</h3></div>
            <p>One row for each task: when it was asked, when somebody responded, when it was closed, and an evaluation.</p>
            {rows.length ? (
              <div className="ax-table">
                <table>
                  <thead><tr><th>Task</th><th>Asked</th><th>Response</th><th>Closed in</th><th>Evaluation</th></tr></thead>
                  <tbody>{rows.map((a, i) => {
                    const e = evaluate(a, facts);
                    return <tr key={i}><td>{a.title}<small>{a.place}</small></td><td>{at(a.askedAt)}</td><td>{a.respondedAt ? spell(a.respondedAt - a.askedAt) : 'None yet'}</td><td>{a.resolvedAt ? spell(a.resolvedAt - a.askedAt) : 'Open'}</td><td title={e.why} className={`ev ${e.result}`}>{e.result}</td></tr>;
                  })}</tbody>
                </table>
              </div>
            ) : <p className="ax-box">No tasks yet. The rows appear as people ask for things on the radio.</p>}
            {facts.actions.length > rows.length && <small>The newest {rows.length} of {facts.actions.length} tasks. The file has all of them.</small>}
            <div className="ax-row">
              <button className="pbtn dark small" disabled={busy} onClick={() => void run('excel', async () => { await download(snap.code); return 'Downloaded.'; })}>Download Excel</button>
              {t.ready && t.on && <button className="pbtn soft small" disabled={busy || !t.followers} onClick={() => void run('excel', () => telegram({ send: 'sheet' }))}>Send it on Telegram</button>}
            </div>
            {note.excel && <p className={note.excel.bad ? 'ax-bad' : 'ax-ok'} role="status">{note.excel.text}</p>}
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
