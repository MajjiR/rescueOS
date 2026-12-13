'use client';
// Every zone that was made, the last used first. A zone can be put to rest: it keeps everything,
// takes no new messages, and can be brought back at any time.
import { useState } from 'react';
import type { OpSummary } from '@/lib/types';

const FEW = 6;
const ago = (t: number) => {
  const m = Math.max(0, Math.round((Date.now() - t) / 60_000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

export default function ZoneList({ ops, loaded, open, pin, activate, pinIcon }: {
  ops: OpSummary[]; loaded: boolean; open: (code: string) => void; pin: (code: string, on: boolean) => void; activate: (code: string, on: boolean) => void; pinIcon: React.ReactNode;
}) {
  const [tab, setTab] = useState<'active' | 'inactive' | 'sim'>('active');
  const [all, setAll] = useState(false);
  const lists = { active: ops.filter((o) => o.active && !o.simulated), inactive: ops.filter((o) => !o.active && !o.simulated), sim: ops.filter((o) => o.simulated) };
  const list = [...lists[tab]].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.lastAt - a.lastAt);
  const empty = { active: 'No active zones. Type a place above to make one.', inactive: 'No inactive zones. Deactivate a zone when its work is over.', sim: 'No simulations yet. Play one from the templates.' };
  return (
    <section className="block pins" id="zones">
      <div className="block-head">
        <h2>Your zones</h2>
        <div className="tabs">
          {([['active', 'Active'], ['inactive', 'Inactive'], ['sim', 'Simulations']] as const).map(([k, label]) => (
            <button key={k} className={tab === k ? 'on' : ''} aria-pressed={tab === k} onClick={() => { setTab(k); setAll(false); }}>{label} {lists[k].length}</button>
          ))}
        </div>
      </div>
      <div className="oplist">
        {!list.length && <p className="empty">{loaded ? empty[tab] : 'Loading…'}</p>}
        {(all ? list : list.slice(0, FEW)).map((o) => (
          <div key={o.code} className={`oprow${o.pinned ? ' pinned' : ''}`}>
            <button className="op-open" onClick={() => open(o.code)}>
              <span className="code">{o.code}</span>
              <span className="grow">{o.name}</span>
              <small>{o.incidents} action{o.incidents === 1 ? '' : 's'} · used {ago(o.lastAt)}</small>
            </button>
            <button className="op-pin" aria-pressed={o.pinned} title={o.pinned ? 'Unpin' : 'Pin to the top'} aria-label={`${o.pinned ? 'Unpin' : 'Pin'} ${o.code}`} onClick={() => pin(o.code, !o.pinned)}>{pinIcon}</button>
            {!o.simulated && <button className="pbtn soft small" title={o.active ? 'Stop taking messages. Nothing is deleted.' : 'Take messages again'} onClick={() => activate(o.code, !o.active)}>{o.active ? 'Deactivate' : 'Activate'}</button>}
          </div>
        ))}
        {list.length > FEW && <button className="pbtn ghost small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button>}
      </div>
    </section>
  );
}
