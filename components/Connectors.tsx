'use client';
// Connectors: how an operation reaches people outside the dashboard. For now that is a Telegram
// bot that anybody can follow with /start.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { inDemo } from '@/lib/demo/mode';
import { at } from '@/lib/report';
import type { Snapshot } from '@/lib/types';
import './connectors.css';

type Note = { text: string; bad?: boolean } | null;

const TRIGGERS = [
  ['An urgent request', 'Priority 1 or 2, always sent. For the rest, the AI decides.'],
  ['A team goes quiet', 'Nobody has heard from them for too long.'],
  ['A task is closed', 'Who closed it and how long it took.'],
];

export default function Connectors({ snap, refresh, close }: { snap: Snapshot; refresh: () => void; close: () => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.body.classList.add('ax-open');
    window.addEventListener('keydown', key);
    return () => { document.body.classList.remove('ax-open'); window.removeEventListener('keydown', key); };
  }, [close]);

  const tell = async (body: object) => {
    setBusy(true);
    setNote(null);
    try {
      const r = await fetch(`/api/ops/${snap.code}/telegram`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = (await r.json().catch(() => null)) as { error?: string; sent?: number } | null;
      setNote(!r.ok ? { text: j?.error ?? 'That did not work. Try again.', bad: true } : j?.sent ? { text: `Sent to ${j.sent} ${j.sent === 1 ? 'follower' : 'followers'}.` } : null);
    } catch {
      setNote({ text: 'The server could not be reached.', bad: true });
    }
    setBusy(false);
    refresh();
  };

  const t = snap.telegram, demo = inDemo();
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
              {t.ready && <label className="ax-switch"><input type="checkbox" role="switch" checked={t.on} disabled={busy} onChange={() => void tell({ on: !t.on })} aria-label="Send Telegram messages" /><i /></label>}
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
                <div className="ax-row">
                  <button className="pbtn soft small" disabled={busy || !t.followers} onClick={() => void tell({ send: 'test' })}>Send a test</button>
                  <button className="pbtn soft small" disabled={busy || !t.followers} onClick={() => void tell({ send: 'sheet' })}>Send the Excel sheet</button>
                </div>
              </div>
            )}
            {t.ready && t.last && <div className="ax-last"><small>Last message, {at(t.last.at)}, sent to {t.last.sent}</small><blockquote>{t.last.text}</blockquote>{t.last.error && <p className="ax-bad">{t.last.error}</p>}</div>}
            {note && <p className={note.bad ? 'ax-bad' : 'ax-ok'} role="status">{note.text}</p>}
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
