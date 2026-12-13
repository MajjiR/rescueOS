import { placeName } from './place';
import type { Incident, Snapshot } from './types';

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Somebody is on it: a unit was sent, or progress was heard. */
export const inProgress = (i: Incident, snap: Snapshot) =>
  i.status === 'open' && (snap.dispatches.some((d) => d.incidentId === i.id && d.status !== 'done') || i.updates.at(-1)?.kind === 'update');

/** The state of the operation in a sentence or two. Counted, not generated. */
export function briefing(snap: Snapshot): string {
  const open = snap.incidents.filter((i) => i.status === 'open' && !i.dupOf);
  const done = snap.incidents.filter((i) => i.status === 'resolved' && !i.dupOf).length;
  if (!open.length) return done ? `Everything reported so far is resolved (${done}).` : 'Nothing reported yet.';
  const waiting = open.filter((i) => !inProgress(i, snap));
  const first = waiting[0];
  return [
    `${count(open.length, 'open action')}, ${waiting.length ? `${waiting.length} with nobody on it` : 'all being handled'}.`,
    first ? `Next: ${first.title}${first.title.includes(placeName(first)) ? '' : `, ${placeName(first)}`}.` : '',
  ].filter(Boolean).join(' ');
}
