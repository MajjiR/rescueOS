// What the dashboard can show in its row of numbers. The AI picks which ones matter now;
// the numbers themselves are always counted here, from the operation.
import { inProgress } from './briefing';
import { needText } from './phrases';
import type { Need, Snapshot } from './types';
import { watched } from './watch';

export type Metric = { n: number; label: string; tone?: 'p1' | 'p2' | 'ok' };

const USUAL = ['open', 'critical', 'in_progress', 'warnings', 'people', 'resolved'];
const TILES = 6;

export function metrics(snap: Snapshot, now: number): Record<string, Metric> {
  const open = snap.incidents.filter((i) => i.status === 'open' && !i.dupOf);
  const busy = snap.units.filter((u) => u.status !== 'idle').length;
  const working = open.filter((i) => inProgress(i, snap)).length;
  const m: Record<string, Metric> = {
    open: { n: open.length, label: 'Open actions' },
    in_progress: { n: working, label: 'In progress' },
    nobody_on_it: { n: open.length - working, label: 'Nobody on it yet', tone: 'p2' },
    critical: { n: open.filter((i) => i.priority === 1).length, label: 'Critical', tone: 'p1' },
    warnings: { n: open.filter((i) => i.warning).length, label: 'Warnings', tone: 'p2' },
    silent_teams: { n: watched(snap, now).filter((w) => w.late).length, label: 'Teams gone silent', tone: 'p1' },
    people: { n: snap.counters.people, label: 'People affected' },
    families: { n: snap.counters.families, label: 'Families affected' },
    blocked: { n: snap.counters.blocked, label: 'Places blocked', tone: 'p2' },
    teams_free: { n: snap.units.length - busy, label: 'Teams free' },
    teams_busy: { n: busy, label: 'Teams on a task' },
    resolved: { n: snap.incidents.filter((i) => i.status === 'resolved' && !i.dupOf).length, label: 'Resolved', tone: 'ok' },
  };
  for (const [need, t] of Object.entries(snap.totals) as [Need, { qty: number; places: number }][]) {
    const word = needText(need, undefined, 'en');
    m[`need:${need}`] = t.qty ? { n: t.qty, label: `${word[0].toUpperCase()}${word.slice(1)} needed` } : { n: t.places, label: `Asking for ${word}` };
  }
  for (const place of new Set(open.map((i) => i.fields.landmark).filter((p): p is string => !!p)))
    m[`place:${place}`] = { n: open.filter((i) => i.fields.landmark === place).length, label: `Open at ${place}` };
  return m;
}

/** The row to show. Open and critical never leave it, whatever the AI picks. */
export function tiles(snap: Snapshot, now: number): Metric[] {
  const m = metrics(snap, now);
  const keys = [...new Set(['open', 'critical', ...(snap.board?.tiles ?? []), ...USUAL])].filter((k) => m[k]).slice(0, TILES);
  return keys.map((k) => m[k]);
}
