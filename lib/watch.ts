// The silence timer. Once somebody is on their way, hearing nothing from them may mean they
// are in trouble, so every task being worked on is timed from the last word about it.
import { inProgress } from './briefing';
import type { Incident, Snapshot } from './types';

export type Watch = { inc: Incident; who: string; silentMs: number; late: boolean };

/** "0:42", "12:05", "1:02:09" */
export const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600);
  const mmss = `${h ? String(Math.floor((s % 3600) / 60)).padStart(2, '0') : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  return h ? `${h}:${mmss}` : mmss;
};

/** Tasks somebody is working on, the longest silence first. A message about the task, a status
 *  from the team's phone or the officer's "Heard from them" starts the timer again. */
export function watched(snap: Snapshot, now: number): Watch[] {
  return snap.incidents
    .filter((i) => i.status === 'open' && !i.dupOf && inProgress(i, snap))
    .map((inc) => {
      const sent = snap.dispatches.filter((d) => d.incidentId === inc.id && d.status !== 'done');
      const heard = Math.max(
        inc.heardAt ?? 0, ...sent.map((d) => d.updatedAt), ...inc.updates.map((u) => u.at),
        ...snap.reports.filter((r) => inc.reportIds.includes(r.id)).map((r) => r.at),
      );
      const names = sent.map((d) => snap.units.find((u) => u.id === d.unitId)?.name).filter(Boolean).join(', ');
      const silentMs = Math.max(0, now - heard);
      return { inc, who: names || inc.updates.at(-1)?.from || 'The team', silentMs, late: silentMs >= snap.quietAfterSec * 1000 };
    })
    .sort((a, b) => b.silentMs - a.silentMs);
}
