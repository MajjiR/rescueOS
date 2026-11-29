// In-memory state for the prototype. Lives on globalThis so it survives
// dev hot-reloads; a server restart clears it ("Load demo" refills it).
import os from 'os';
import { DEMO } from './demo';
import { extract, priorityOf } from './extract';
import { PLACES, midpoint, placeByName } from './gazetteer';
import type { AckStatus, Dispatch, Fields, Incident, LaneState, Report, ReportInput, Snapshot, Team, Urgency } from './types';

type DB = { reports: Report[]; incidents: Incident[]; dispatches: Dispatch[]; seq: number };

const g = globalThis as unknown as { __rescueos?: DB };
const db: DB = (g.__rescueos ??= { reports: [], incidents: [], dispatches: [], seq: 0 });

const TEAMS = [
  { id: 'alpha', name: 'Team Alpha', x: 22, y: 50 },
  { id: 'bravo', name: 'Team Bravo', x: 55, y: 30 },
  { id: 'charlie', name: 'Team Charlie', x: 88, y: 42 },
];

const nextId = (prefix: string) => `${prefix}${++db.seq}`;
const RANK: Record<Urgency, number> = { low: 0, medium: 1, high: 2, critical: 3 };
const placeKey = (f: Fields) => f.landmark?.toLowerCase() ?? null;

/** An incident's fields are always recomputed from its original reports. */
function combine(inc: Incident) {
  const fs = db.reports.filter((r) => inc.reportIds.includes(r.id)).map((r) => r.fields);
  const people = fs.map((f) => f.people).filter((n): n is number => n != null);
  inc.fields = {
    landmark: fs.find((f) => f.landmark)?.landmark ?? null,
    people: people.length ? Math.max(...people) : null,
    needs: [...new Set(fs.flatMap((f) => f.needs))],
    blocked: [...new Set(fs.flatMap((f) => f.blocked))],
    urgency: fs.reduce<Urgency>((u, f) => (RANK[f.urgency] > RANK[u] ? f.urgency : u), 'low'),
  };
  inc.priority = priorityOf(inc.fields);
  inc.placeId = placeByName(inc.fields.landmark)?.id ?? null;
}

export function addReport(input: ReportInput): Report {
  const existing = db.reports.find((r) => r.clientId === input.clientId);
  if (existing) return existing; // a retried offline sync

  const incident: Incident = {
    id: nextId('I'),
    reportIds: [],
    fields: input.fields,
    priority: 4,
    placeId: null,
    dupOf: null,
    createdAt: input.createdAt,
  };
  const report: Report = { ...input, id: nextId('R'), receivedAt: Date.now(), incidentId: incident.id };

  // Same landmark as an open incident: flag as a likely duplicate.
  // Nothing is merged until the officer confirms.
  const key = placeKey(input.fields);
  const match = key ? db.incidents.find((i) => !i.dupOf && placeKey(i.fields) === key) : undefined;
  incident.dupOf = match?.id ?? null;

  incident.reportIds.push(report.id);
  db.reports.push(report);
  db.incidents.push(incident);
  combine(incident);
  return report;
}

/** Officer confirms a likely duplicate. Reports move over; none are deleted. */
export function merge(incidentId: string) {
  const child = db.incidents.find((i) => i.id === incidentId);
  const parent = child?.dupOf ? db.incidents.find((i) => i.id === child.dupOf) : undefined;
  if (!child || !parent) return false;
  parent.reportIds.push(...child.reportIds);
  for (const r of db.reports) if (r.incidentId === child.id) r.incidentId = parent.id;
  for (const d of db.dispatches) if (d.incidentId === child.id) d.incidentId = parent.id;
  db.incidents = db.incidents.filter((i) => i !== child);
  combine(parent);
  return true;
}

export function keepSeparate(incidentId: string) {
  const inc = db.incidents.find((i) => i.id === incidentId);
  if (!inc) return false;
  inc.dupOf = null;
  return true;
}

const activeDispatch = (teamId: string) =>
  db.dispatches.filter((d) => d.teamId === teamId && d.status !== 'done').pop();

export function dispatch(incidentId: string, teamId: string) {
  const inc = db.incidents.find((i) => i.id === incidentId);
  const team = TEAMS.find((t) => t.id === teamId);
  if (!inc || !team || activeDispatch(teamId)) return false;
  const f = inc.fields;
  const instruction =
    `${team.name}: go to ${f.landmark ?? 'unknown location'}.` +
    (f.people != null ? ` ${f.people} people.` : '') +
    (f.needs.length ? ` Needs: ${f.needs.join(', ')}.` : '') +
    (f.blocked.length ? ` Avoid ${f.blocked.join(', ')}.` : '');
  const now = Date.now();
  db.dispatches.push({ id: nextId('D'), teamId, incidentId, instruction, status: 'dispatched', createdAt: now, updatedAt: now });
  return true;
}

export function ack(dispatchId: string, status: AckStatus) {
  const d = db.dispatches.find((x) => x.id === dispatchId);
  if (!d) return false;
  d.status = status;
  d.updatedAt = Date.now();
  return true;
}

export function reset() {
  db.reports = [];
  db.incidents = [];
  db.dispatches = [];
}

export function loadDemo() {
  reset();
  const now = Date.now();
  DEMO.forEach((d, i) =>
    addReport({
      clientId: `demo-${i + 1}`,
      createdAt: now - d.minsAgo * 60_000,
      transcript: d.text,
      lang: d.lang,
      fields: extract(d.text),
    }),
  );
}

export function snapshot(host: string | null, proto: string): Snapshot {
  // Counters use confirmed incidents only, so an unconfirmed duplicate
  // is not counted twice. Blocked lanes come from every report.
  const open = db.incidents.filter((i) => !i.dupOf);
  const count = (need: 'medical' | 'food' | 'water') => open.filter((i) => i.fields.needs.includes(need)).length;

  const blockedNames = new Set(db.incidents.flatMap((i) => i.fields.blocked));
  const lanes: Record<string, LaneState> = {};
  for (const p of PLACES) {
    const seen = db.incidents.some((i) => i.placeId === p.id);
    lanes[p.id] = blockedNames.has(p.name) ? 'blocked' : seen ? 'checked' : 'unchecked';
  }

  const teams: Team[] = TEAMS.map((t) => {
    const d = activeDispatch(t.id);
    const inc = d && db.incidents.find((i) => i.id === d.incidentId);
    const place = inc?.placeId ? PLACES.find((p) => p.id === inc.placeId) : undefined;
    let { x, y } = t;
    if (d && place) {
      const [px, py] = midpoint(place);
      if (d.status === 'reached') [x, y] = [px + 3, py + 3];
      else if (d.status === 'on the way') [x, y] = [(x + px) / 2, (y + py) / 2];
    }
    return { ...t, x, y, status: d?.status ?? 'idle' };
  });

  const port = host?.split(':')[1] ?? '3000';
  const phoneUrls = Object.values(os.networkInterfaces())
    .flat()
    .filter((n) => n && n.family === 'IPv4' && !n.internal)
    .map((n) => `${proto}://${n!.address}:${port}/m`);

  return {
    reports: db.reports,
    incidents: [...db.incidents].sort((a, b) => a.priority - b.priority || a.createdAt - b.createdAt),
    dispatches: db.dispatches,
    teams,
    lanes,
    counters: {
      criticalSurvivors: open.filter((i) => i.priority === 1).reduce((n, i) => n + (i.fields.people ?? 0), 0),
      medical: count('medical'),
      food: count('food'),
      water: count('water'),
      blockedLanes: blockedNames.size,
      uncheckedLanes: Object.values(lanes).filter((s) => s === 'unchecked').length,
    },
    phoneUrls,
  };
}
