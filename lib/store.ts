// Rescue operations, each joined by a code. Stored in Postgres on AWS RDS when
// configured (lib/db.ts), otherwise in memory on globalThis for local dev.
// Rules stay synchronous on a loaded Op; withOp() loads, applies and saves.
import os from 'os';
import { dbOn, pool, ready } from './db';
import { extract, intentOf, priorityOf } from './extract';
import { leavesDoubt, saysClosed, saysWarning, titleFor } from './intent';
import { scenarioById, type Scenario, type SimEvent } from './scenarios';
import { soundsLike } from './sounds-like';
import type {
  AckStatus, Dispatch, Fields, Incident, Lang, LatLng, Member, Message, Need, OpSummary, PlaceSource, Report, Role, SayInput,
  ScenarioId, Snapshot, Unit, Urgency, Zone,
} from './types';

type Sim = { running: boolean; done: boolean; speed: number; clock: number; last: number; next: number };

type Place = { name: string; aliases: string[]; at: LatLng; source: PlaceSource };

export type Op = {
  code: string;
  name: string;
  scenario: Scenario;
  zone: Zone; // phones inside it can find and join the operation without the code
  createdAt: number;
  reports: Report[];
  incidents: Incident[];
  dispatches: Dispatch[];
  units: Unit[];
  messages: Message[];
  members: Map<string, Member>;
  seen: Set<string>; // clientIds already stored
  seq: number;
  sim: Sim | null;
  places: Place[];
  mapPlaces: Snapshot['mapPlaces'];
  quietAfterSec: number;
};

const g = globalThis as unknown as { __rescueos2?: Map<string, Op> };
const ops: Map<string, Op> = (g.__rescueos2 ??= new Map());

const ll = ([lat, lng]: [number, number]): LatLng => ({ lat, lng });
const RANK: Record<Urgency, number> = { low: 0, medium: 1, high: 2, critical: 3 };
const MEDICAL: Need[] = ['medical', 'ambulance', 'stretcher', 'wheelchair', 'medicine', 'oxygen'];

function metres(a: LatLng, b: LatLng) {
  const dy = (a.lat - b.lat) * 110_540;
  const dx = (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
}

// ---------- places of one operation ----------

const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().split(' ').filter((w) => w && !/^(the|no|number)$/.test(w));
const MAX_HEARD = 30;

/** The operation's own place for a spoken name. "Gate A" also finds "Scaler Gate A" when only one fits. */
export function findPlace(op: Op, name: string | null | undefined): Place | null {
  const w = words(name ?? '');
  if (!w.length) return null;
  const same = (s: string) => words(s).join(' ') === w.join(' ');
  const exact = op.places.find((p) => same(p.name) || p.aliases.some(same));
  if (exact) return exact;
  const holds = op.places.filter((p) => w.every((x) => words(p.name).includes(x)));
  return holds.length === 1 ? holds[0] : null;
}

/** When no known place was named, the one the words sound like. Marked, so people can check it. */
function guessPlace(op: Op, text: string, f: Fields): Fields {
  if (findPlace(op, f.landmark) || /\s(\p{L}|\d{1,3})$/u.test(f.landmark ?? '')) return f; // known, or plain like "Room 5"
  const guess = soundsLike(f.landmark ?? text, op.places.filter((p) => p.source !== 'heard').map((p) => p.name));
  return guess ? { ...f, landmark: guess.name, heardAs: guess.heard } : f;
}

/** A name nobody has put on the map yet gets a spot inside the zone, so it can be seen and
 *  moved. It is never used as a real position. */
function heardPlace(op: Op, name: string): Place | null {
  const n = op.places.filter((p) => p.source === 'heard').length;
  if (n >= MAX_HEARD) return null;
  const { center, radius } = op.zone;
  let at = center;
  for (let share = 0.6; share > 0.05; share -= 0.1) {
    const angle = (n * 137.5 * Math.PI) / 180;
    const d = radius * share;
    at = { lat: center.lat + (d * Math.cos(angle)) / 110_540, lng: center.lng + (d * Math.sin(angle)) / (111_320 * Math.cos((center.lat * Math.PI) / 180)) };
    if (inZone(at, op.zone)) break;
  }
  const place: Place = { name, aliases: [], at, source: 'heard' };
  op.places.push(place);
  return place;
}

/** Officer sets where a place is. Everything reported there moves with it. */
export function setPlace(op: Op, name: unknown, at: LatLng | undefined) {
  const clean = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ').slice(0, 40) : '';
  if (!clean || !Number.isFinite(at?.lat) || !Number.isFinite(at?.lng)) return false;
  const pos = { lat: at!.lat, lng: at!.lng };
  const key = words(clean).join(' ');
  if (!key) return false;
  let place = op.places.find((p) => words(p.name).join(' ') === key);
  if (place) Object.assign(place, { at: pos, source: 'officer' });
  else {
    if (op.places.length >= 200) return false;
    op.places.push((place = { name: clean, aliases: [], at: pos, source: 'officer' }));
  }
  for (const i of op.incidents) {
    const gps = op.reports.some((r) => r.incidentId === i.id && r.gps);
    if (!gps && i.fields.landmark && words(i.fields.landmark).join(' ') === key) Object.assign(i, { loc: pos, located: true });
  }
  return true;
}

export function removePlace(op: Op, name: unknown) {
  const before = op.places.length;
  op.places = op.places.filter((p) => p.name !== name);
  return op.places.length < before;
}

/** Places found on the map. Names already known are kept as they are. */
export function addMapPlaces(op: Op, found: { name: string; at: LatLng }[] | null) {
  if (!found) return void (op.mapPlaces = 'failed');
  let added = 0;
  for (const f of found) {
    if (!inZone(f.at, op.zone)) continue;
    const known = op.places.find((p) => words(p.name).join(' ') === words(f.name).join(' '));
    if (known && known.source !== 'heard') continue;
    if (setPlace(op, f.name, f.at)) findPlace(op, f.name)!.source = 'map';
    added++;
  }
  op.mapPlaces = added || op.places.some((p) => p.source === 'map') ? 'found' : 'empty';
}

/** What the model needs to know to read a message in this operation. */
export const contextOf = (op: Op) => ({
  about: op.scenario.title,
  places: op.places.map((p) => p.name),
  open: op.incidents.filter((i) => i.status === 'open' && !i.dupOf).slice(-25).map((i) => ({
    id: i.id, place: i.fields.landmark, title: i.title, by: op.reports.find((r) => r.id === i.reportIds[0])?.from ?? null,
  })),
  recent: op.messages.slice(-10).map((m) => ({ from: m.from, text: m.english ?? m.text, secondsAgo: Math.round((Date.now() - m.at) / 1000) })),
});

// ---------- operations ----------

const QUIET_AFTER_SEC = 120;

/** How long a team may be silent before the alert. */
export function setQuietAfter(op: Op, seconds: unknown) {
  if (typeof seconds !== 'number' || !(seconds >= 15 && seconds <= 3600)) return false;
  op.quietAfterSec = Math.round(seconds);
  return true;
}

/** The officer heard from the team: the silence timer starts again. */
export function heardFrom(op: Op, incidentId: string) {
  const inc = op.incidents.find((i) => i.id === incidentId && i.status === 'open');
  if (inc) inc.heardAt = Date.now();
  return !!inc;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Start an operation. With `custom`, the officer has drawn their own zone
 *  anywhere on the map: the chosen disaster type supplies the kinds of unit,
 *  placed around the new centre, and there is no script to play. */
export async function createOp(scenarioId: ScenarioId, simulate: boolean, custom?: { name: string; center: LatLng; radius: number; polygon?: LatLng[] }): Promise<string | null> {
  const base = scenarioById(scenarioId);
  if (!base) return null;
  const drawn = custom?.polygon ? zoneFromPolygon(custom.polygon) : null;
  if (custom && drawn) custom = { ...custom, center: drawn.center, radius: drawn.radius };
  const scenario: Scenario = custom
    ? {
        ...base,
        where: custom.name,
        center: [custom.center.lat, custom.center.lng],
        zoom: custom.radius > 4000 ? 12 : custom.radius > 1500 ? 13 : 14,
        places: [],
        script: [],
        units: base.units.map((u) => ({ ...u, at: [custom.center.lat + (u.at[0] - base.center[0]), custom.center.lng + (u.at[1] - base.center[1])] })),
      }
    : base;
  if (dbOn()) await ready();
  let code = '';
  do {
    code = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
  } while (ops.has(code) || (dbOn() && (await pool().query('select 1 from ops where code = $1', [code])).rowCount));
  const now = Date.now();
  const op: Op = {
    code,
    name: `${scenario.title} · ${scenario.where.split(',')[0]}`,
    scenario,
    zone: drawn ?? { center: ll(scenario.center), radius: clampRadius(custom?.radius ?? (base.id === 'fire' ? 800 : base.id === 'crowd' ? 500 : 2500)) },
    createdAt: now,
    reports: [],
    incidents: [],
    dispatches: [],
    units: scenario.units.map((u, i) => ({ id: `U${i + 1}`, name: u.name, kind: u.kind, base: ll(u.at), pos: ll(u.at), status: 'idle' })),
    messages: [],
    members: new Map(),
    seen: new Set(),
    seq: 0,
    places: scenario.places.map((p) => ({ name: p.name, aliases: p.aliases, at: ll(p.at), source: 'scenario' })),
    mapPlaces: 'none',
    quietAfterSec: QUIET_AFTER_SEC,
    sim: simulate && scenario.script.length ? { running: true, done: false, speed: 1, clock: 0, last: now, next: 0 } : null,
  };
  if (dbOn()) {
    await ready();
    await pool().query('insert into ops (code, created_at, data) values ($1, $2, $3)', [code, now, toJson(op)]);
  } else ops.set(code, op);
  return code;
}

const clampRadius = (r: number) => Math.min(50_000, Math.max(200, Math.round(r) || 2500));

/** A drawn polygon as a zone, or null when it is not a usable shape. */
export function zoneFromPolygon(points: unknown): Zone | null {
  if (!Array.isArray(points) || points.length < 3 || points.length > 80) return null;
  const polygon: LatLng[] = [];
  for (const p of points as LatLng[]) {
    if (!Number.isFinite(p?.lat) || !Number.isFinite(p?.lng)) return null;
    polygon.push({ lat: p.lat, lng: p.lng });
  }
  const center = {
    lat: polygon.reduce((n, p) => n + p.lat, 0) / polygon.length,
    lng: polygon.reduce((n, p) => n + p.lng, 0) / polygon.length,
  };
  const radius = Math.max(200, Math.round(Math.max(...polygon.map((p) => metres(center, p)))));
  return { center, radius, polygon };
}

/** Is this position inside the zone? Ray casting for a polygon, distance for a circle. */
export function inZone(pos: LatLng, zone: Zone) {
  if (!zone.polygon) return metres(pos, zone.center) <= zone.radius;
  let inside = false;
  const pts = zone.polygon;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if (a.lat > pos.lat !== b.lat > pos.lat && pos.lng < ((b.lng - a.lng) * (pos.lat - a.lat)) / (b.lat - a.lat) + a.lng) inside = !inside;
  }
  return inside;
}

export function setZone(op: Op, center: LatLng, radius: number, polygon?: unknown) {
  if (polygon) {
    const drawn = zoneFromPolygon(polygon);
    if (!drawn) return false;
    op.zone = drawn;
    return true;
  }
  if (!Number.isFinite(center?.lat) || !Number.isFinite(center?.lng)) return false;
  op.zone = { center: { lat: center.lat, lng: center.lng }, radius: clampRadius(radius) };
  return true;
}

// ---------- persistence ----------

const toJson = (op: Op) => JSON.stringify({ ...op, members: [...op.members.entries()], seen: [...op.seen] });
/** Rows saved by an earlier version may lack the newer fields. */
function fromJson(d: Record<string, unknown>): Op {
  const op = { ...(d as unknown as Op), members: new Map(d.members as [string, Member][]), seen: new Set(d.seen as string[]) };
  op.places ??= op.scenario.places.map((p) => ({ name: p.name, aliases: p.aliases, at: ll(p.at), source: 'scenario' as const }));
  op.mapPlaces ??= 'none';
  op.quietAfterSec ??= QUIET_AFTER_SEC;
  for (const i of op.incidents) {
    i.title ??= titleFor(i.fields.needs, i.fields.blocked);
    i.warning ??= false;
    i.updates ??= [];
    i.maybe ??= null;
  }
  return op;
}

/** Load an operation, apply `fn` to it, and save it back. Rows are locked for the
 *  whole change, so two instances never overwrite each other. */
export async function withOp<T>(code: string, fn: (op: Op) => T): Promise<{ op: Op; result: T } | null> {
  const key = String(code ?? '').toUpperCase();
  if (!dbOn()) {
    const op = ops.get(key);
    return op ? { op, result: fn(op) } : null;
  }
  await ready();
  const c = await pool().connect();
  try {
    await c.query('begin');
    const r = await c.query('select data from ops where code = $1 for update', [key]);
    if (!r.rowCount) { await c.query('rollback'); return null; }
    const op = fromJson(r.rows[0].data);
    const before = toJson(op);
    const result = fn(op);
    const after = toJson(op);
    // every open dashboard reads once a second; most reads change nothing
    if (after !== before) await c.query('update ops set data = $2, updated_at = now() where code = $1', [key, after]);
    await c.query('commit');
    return { op, result };
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Memory mode only (local dev and tests): the live object for a code. */
export const getOp = (code: string) => (dbOn() ? null : ops.get(String(code ?? '').toUpperCase()) ?? null);

/** Read-only: does this operation exist? */
export async function hasOp(code: string) {
  const key = String(code ?? '').toUpperCase();
  if (!dbOn()) return ops.has(key);
  await ready();
  return Boolean((await pool().query('select 1 from ops where code = $1', [key])).rowCount);
}

async function allOps(): Promise<Op[]> {
  if (!dbOn()) return [...ops.values()];
  await ready();
  const r = await pool().query('select data from ops order by created_at desc limit 200');
  return r.rows.map((x) => fromJson(x.data));
}

export async function listOps(): Promise<OpSummary[]> {
  return (await allOps())
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((o) => ({
      code: o.code, name: o.name, scenarioId: o.scenario.id, createdAt: o.createdAt,
      incidents: o.incidents.filter((i) => !i.dupOf).length, reports: o.reports.length, simulated: !!o.sim, zone: o.zone,
    }));
}

/** Operations whose zone contains this position, nearest first. */
export async function nearby(pos: LatLng): Promise<OpSummary[]> {
  return (await listOps())
    .filter((o) => inZone(pos, o.zone))
    .sort((a, b) => metres(pos, a.zone.center) - metres(pos, b.zone.center));
}

const nextId = (op: Op, prefix: string) => `${prefix}${++op.seq}`;
const unitByName = (op: Op, name: string | undefined) => op.units.find((u) => u.name === name) ?? null;
const activeDispatch = (op: Op, unitId: string) => op.dispatches.filter((d) => d.unitId === unitId && d.status !== 'done').pop();

function post(op: Op, m: Omit<Message, 'id' | 'at'>) {
  op.messages.push({ ...m, id: nextId(op, 'M'), at: Date.now() });
  if (op.messages.length > 300) op.messages.splice(0, op.messages.length - 300);
}

// ---------- reports and incidents ----------

/** An incident's fields are always recomputed from its original reports. */
function combine(op: Op, inc: Incident) {
  const fs = op.reports.filter((r) => inc.reportIds.includes(r.id)).map((r) => r.fields);
  const max = (pick: (f: Fields) => number | null | undefined) => {
    const ns = fs.map(pick).filter((n): n is number => n != null);
    return ns.length ? Math.max(...ns) : null;
  };
  const needs = [...new Set(fs.flatMap((f) => f.needs))];
  const qty: Fields['qty'] = {};
  for (const n of needs) {
    const q = max((f) => f.qty[n]); // duplicates repeat the same ask, so take the largest, not the sum
    if (q != null) qty[n] = q;
  }
  inc.fields = {
    landmark: fs.find((f) => f.landmark)?.landmark ?? null,
    people: max((f) => f.people),
    families: max((f) => f.families),
    critical: max((f) => f.critical),
    needs,
    qty,
    blocked: [...new Set(fs.flatMap((f) => f.blocked))],
    urgency: fs.reduce<Urgency>((u, f) => (RANK[f.urgency] > RANK[u] ? f.urgency : u), 'low'),
  };
  const placed = fs.filter((f) => f.landmark && f.landmark === inc.fields.landmark);
  if (placed.length && placed.every((f) => f.heardAs)) inc.fields.heardAs = placed[0].heardAs; // once somebody says it clearly, it is no guess
  inc.priority = priorityOf(inc.fields);
  inc.title = fs.find((f) => f.task)?.task ?? titleFor(inc.fields.needs, inc.fields.blocked);
  inc.warning = fs.some((f) => f.warning);
  if (inc.warning && inc.priority > 2) inc.priority = 2; // a danger goes above routine requests
}

type Speaker = { from: string; role: Role; unitId: string | null; lang: Lang; gps: LatLng | null; simulated: boolean };

/** Who is speaking, as one conversation. Handsets are told apart less surely than channels,
 *  so everybody on one radio channel counts together. */
const RADIO = /^Radio \(/;
const line = (from: string) => from.replace(/^(Radio \([^,)]+),.*$/, '$1');
/** This person or channel reported it, or spoke about it before. */
const involved = (op: Op, i: Incident, from: string) =>
  op.reports.some((r) => i.reportIds.includes(r.id) && line(r.from) === line(from)) || i.updates.some((u) => line(u.from) === line(from));

function addReport(op: Op, who: Speaker, clientId: string, text: string, fields: Fields, corrections: string[], quiet = false) {
  // where it goes on the map: the phone's GPS, else the named place, else the unit, else the centre
  const unit = op.units.find((u) => u.id === who.unitId);
  const spoken = fields.landmark?.replace(/(^|\s)(\p{Ll})/gu, (_, gap, c) => gap + c.toUpperCase()) ?? null;
  if (spoken !== fields.landmark) fields = { ...fields, landmark: spoken };
  const mine = findPlace(op, fields.landmark);
  if (mine && mine.name !== fields.landmark) fields = { ...fields, landmark: mine.name };
  // only this operation's own places: another site's "Gate A" is somewhere else
  const mapped = mine && mine.source !== 'heard' ? mine.at : null;
  const known = who.gps ?? mapped ?? unit?.pos ?? null;
  const loc = known ?? (mine ?? (fields.landmark ? heardPlace(op, fields.landmark) : null))?.at ?? ll(op.scenario.center);

  // Same place name, or within 150 m of an open incident: flag as a likely duplicate.
  // Nothing is merged until the officer confirms. Reports with no known position (radio
  // carries no GPS) all sit at the centre, which says nothing about them being the same.
  // The model says what each report asks for, so two different needs at one gate stay two items.
  const key = fields.landmark?.toLowerCase();
  const differs = (i: Incident) => !!fields.task && !!fields.needs.length && !!i.fields.needs.length && !fields.needs.some((n) => i.fields.needs.includes(n));
  const match = op.incidents.find(
    (i) => i.status === 'open' && !i.dupOf && !differs(i) && ((key && i.fields.landmark?.toLowerCase() === key) || (known && i.located && metres(i.loc, loc) < 150)),
  );

  // people repeat themselves on the radio: one channel asking again for the same thing at the
  // same place is one task, not two. Phones are left to the officer, who sees both reports.
  const again = RADIO.test(who.from) && key && op.incidents.find((i) => i.status === 'open' && !i.dupOf && i.fields.landmark?.toLowerCase() === key
    && involved(op, i, who.from) && (!fields.needs.length || fields.needs.some((n) => i.fields.needs.includes(n))));
  if (again) {
    const id = nextId(op, 'R');
    op.reports.push({ id, clientId, at: Date.now(), from: who.from, role: who.role, transcript: text, corrections, lang: who.lang, fields, gps: who.gps, loc, incidentId: again.id, simulated: false });
    again.reportIds.push(id);
    again.maybe = null; // still asking, so it is not over
    combine(op, again);
    if (!quiet) post(op, { from: who.from, role: who.role, unitId: who.unitId, text, lang: who.lang, kind: 'report', reportId: id, loc, simulated: false });
    return;
  }

  const incident: Incident = {
    id: nextId(op, 'I'), reportIds: [], fields, priority: 4, loc, located: !!known, dupOf: match?.id ?? null, status: 'open', createdAt: Date.now(),
    title: '', warning: false, updates: [], maybe: null,
  };
  const report: Report = {
    id: nextId(op, 'R'), clientId, at: Date.now(), from: who.from, role: who.role, transcript: text, corrections,
    lang: who.lang, fields, gps: who.gps, loc, incidentId: incident.id, simulated: who.simulated,
  };
  incident.reportIds.push(report.id);
  op.reports.push(report);
  op.incidents.push(incident);
  combine(op, incident);
  if (!quiet) post(op, { from: who.from, role: who.role, unitId: who.unitId, text, lang: who.lang, kind: 'report', reportId: report.id, loc, simulated: who.simulated });
}

/** Something said from a phone. Safe to retry: a clientId is stored once. */
export function say(op: Op, input: SayInput) {
  if (op.seen.has(input.clientId)) return;
  op.seen.add(input.clientId);
  const who: Speaker = { from: input.from, role: input.role, unitId: input.unitId, lang: input.lang, gps: input.gps, simulated: false };
  if (input.kind === 'report' && input.fields) {
    addReport(op, who, input.clientId, input.text, guessPlace(op, input.english ?? input.text, input.fields), input.corrections ?? []);
    // "medical help at the food court, and in hall B": a task each, said once
    for (const [k, f] of (input.more ?? []).entries()) addReport(op, who, `${input.clientId}+${k + 1}`, input.text, guessPlace(op, f.landmark ?? '', f), [], true);
  }
  else if (!follow(op, who, input)) post(op, { ...who, text: input.text, kind: 'talk', reportId: null, loc: input.gps });
}

// ---------- progress and closing, by voice ----------

const CARE: Need[] = ['medical', 'ambulance', 'stretcher', 'oxygen', 'medicine', 'wheelchair'];
const related = (a: Need[], b: Need[]) => a.some((n) => b.includes(n) || (CARE.includes(n) && b.some((m) => CARE.includes(m))));

const FILLER = /^(is|are|was|has|have|been|the|a|an|at|in|on|of|for|now|ok|okay|yes|copy|that|over|out|command|control|it|its|this|all|clear|everything|here|there|we|got|issue|issues|problem|problems|matter|matters|case|situation|thing|work|resolved|solved|sorted|cleared|fixed|handled|completed|done|का|की|के|है|हैं|मामला|समस्या|हल|हो|गया|गई|ठीक|पर|में|अब|सब|काम)$/;
/** "Gate A is resolved" says nothing about which thing at gate A. */
const onlyPlace = (text: string, place: string | null) => {
  const spoken = words(place ?? '');
  const rest = words(text).filter((w) => !FILLER.test(w) && !spoken.includes(w) && !SPOT_WORDS.test(w));
  return !rest.length;
};
const SPOT_WORDS = /^(गेट|ए|बी|सी|डी|గేట్|ఏ|బి|సి|డి)$/;

/** Which open incidents a message is about. One answer means it is clear. */
function about(op: Op, landmark: string | null, needs: Need[], itemId: string | null | undefined, text: string): Incident[] {
  const open = op.incidents.filter((i) => i.status === 'open' && !i.dupOf);
  const name = findPlace(op, landmark)?.name ?? landmark;
  const here = name ? open.filter((i) => i.fields.landmark?.toLowerCase() === name.toLowerCase()) : open;
  if (name) {
    // the model may choose between things at the place that was named, never somewhere else
    const picked = here.find((i) => i.id === itemId);
    if (picked && (here.length === 1 || !onlyPlace(text, name))) return [picked];
    if (onlyPlace(text, name)) return here;
  }
  if (!needs.length) return here;
  const fit = here.filter((i) => !i.fields.needs.length || related(needs, i.fields.needs));
  return fit.length ? fit : name ? here.concat(here) : []; // something else at this place: not clear
}

/** "All resolved" is about more than one thing, so it is asked. */
const EVERYTHING = /\b(all|everything) (is |are |has been |have been )?(resolved|done|over|cleared|fixed|sorted)\b/i;

/** "Gate A is resolved", "the medical team has reached gate A". True when it was used. */
function follow(op: Op, who: Speaker, input: Pick<SayInput, 'text' | 'intent' | 'itemId' | 'fields' | 'english'>): boolean {
  const { text, english } = input;
  const closes = input.intent ? input.intent === 'resolved' && !leavesDoubt(english ?? text) && !leavesDoubt(text) : saysClosed(text);
  const intent = input.intent ?? intentOf(text, op.places.map((p) => p.name));
  if (intent === 'talk') return false;
  const f = guessPlace(op, english ?? text, input.fields ?? extract(text, op.places.map((p) => p.name)));
  const named = !!f.landmark || f.needs.length > 0;
  let found = about(op, f.landmark, f.needs, input.itemId, english ?? text);
  // "the emergency is over" names no place: what this channel was talking about before decides
  const mine = found.filter((i) => involved(op, i, who.from));
  if (found.length > 1 && mine.length === 1 && (!named || !f.landmark)) found = mine;
  if (!named && found.length > 1) found = found.filter((i) => i.id === input.itemId);
  const items = [...new Set(found)];
  if (!items.length) return false;
  // with no place, or only a guess at one, it closes for the people whose task it is, and asks for anybody else
  const clear = found.length === 1 && (!closes || (named && !!f.landmark && !f.heardAs) || (!EVERYTHING.test(text) && involved(op, items[0], who.from)));

  const said = { at: Date.now(), from: who.from, text, english };
  if (clear) {
    if (closes) close(op, items[0], said);
    else {
      items[0].updates.push({ ...said, kind: 'update' });
      if (leavesDoubt(text) || leavesDoubt(english ?? '')) items[0].maybe = null; // "not yet" answers the question
    }
  } else if (closes) {
    for (const i of items) i.maybe = { from: who.from, text: english ?? text };
  } else return false;
  post(op, { ...who, text, kind: 'talk', reportId: null, loc: items[0].located ? items[0].loc : null, ...(english ? { english } : {}) });
  return true;
}

function close(op: Op, inc: Incident, said: { at: number; from: string; text: string; english?: string | null }) {
  // reports waiting to be confirmed as the same thing are over too
  for (const i of op.incidents.filter((x) => x === inc || x.dupOf === inc.id)) {
    i.status = 'resolved';
    i.maybe = null;
    i.updates.push({ ...said, kind: 'resolved' });
    for (const d of op.dispatches) if (d.incidentId === i.id && d.status !== 'done') Object.assign(d, { status: 'done', updatedAt: said.at });
  }
}

/** It was not over after all. */
export function reopen(op: Op, incidentId: string) {
  const inc = op.incidents.find((i) => i.id === incidentId && i.status === 'resolved');
  if (!inc) return false;
  inc.status = 'open';
  inc.updates.push({ at: Date.now(), from: 'Command', text: 'Reopened', kind: 'reopened' });
  return true;
}

/** Officer says a possible closing was about something else. */
export function notOver(op: Op, incidentId: string) {
  const inc = op.incidents.find((i) => i.id === incidentId);
  if (!inc) return false;
  inc.maybe = null;
  return true;
}

/** Officer confirms a likely duplicate. Reports move over; none are deleted. */
export function merge(op: Op, incidentId: string) {
  const child = op.incidents.find((i) => i.id === incidentId);
  const parent = child?.dupOf ? op.incidents.find((i) => i.id === child.dupOf) : undefined;
  if (!child || !parent) return false;
  parent.reportIds.push(...child.reportIds);
  if (!parent.located && child.located) Object.assign(parent, { loc: child.loc, located: true });
  for (const r of op.reports) if (r.incidentId === child.id) r.incidentId = parent.id;
  for (const d of op.dispatches) if (d.incidentId === child.id) d.incidentId = parent.id;
  op.incidents = op.incidents.filter((i) => i !== child);
  combine(op, parent);
  return true;
}

export function keepSeparate(op: Op, incidentId: string) {
  const inc = op.incidents.find((i) => i.id === incidentId);
  if (!inc) return false;
  inc.dupOf = null;
  return true;
}

export function resolve(op: Op, incidentId: string) {
  const inc = op.incidents.find((i) => i.id === incidentId);
  if (!inc) return false;
  if (inc.status === 'open') inc.updates.push({ at: Date.now(), from: 'Command', text: 'Closed in the command centre', kind: 'resolved' });
  inc.status = 'resolved';
  inc.maybe = null;
  return true;
}

// ---------- dispatch ----------

export function dispatch(op: Op, incidentId: string, unitId: string, simulated = false) {
  const inc = op.incidents.find((i) => i.id === incidentId);
  const unit = op.units.find((u) => u.id === unitId);
  if (!inc || !unit || inc.status !== 'open' || activeDispatch(op, unitId)) return false;
  const f = inc.fields;
  const counts = [
    f.people != null && `${f.people} people`,
    f.families != null && `${f.families} families`,
    f.critical != null && `${f.critical} critical`,
  ].filter(Boolean).join(', ');
  const needs = f.needs.map((n) => (f.qty[n] != null ? `${n} ×${f.qty[n]}` : n)).join(', ');
  const instruction =
    // never send a team to the centre of the zone as if somebody had reported from there
    (inc.located || f.landmark ? `${unit.name}: go to ${f.landmark ?? 'the marked position'}` : `${unit.name}: location not given, ask the sender where they are.`) +
    (inc.located ? ` (${inc.loc.lat.toFixed(4)}, ${inc.loc.lng.toFixed(4)}).` : f.landmark ? '.' : '') +
    (counts ? ` ${counts}.` : '') + (needs ? ` Needs: ${needs}.` : '') + (f.blocked.length ? ` Avoid ${f.blocked.join(', ')}.` : '');
  const now = Date.now();
  op.dispatches.push({ id: nextId(op, 'D'), unitId, incidentId, instruction, status: 'dispatched', createdAt: now, updatedAt: now });
  post(op, { from: 'Command', role: 'officer', unitId, text: instruction, lang: 'en', kind: 'dispatch', reportId: null, loc: inc.loc, simulated });
  return true;
}

export function ack(op: Op, unitId: string, status: AckStatus, by: string, simulated = false) {
  const d = activeDispatch(op, unitId);
  const unit = op.units.find((u) => u.id === unitId);
  if (!d || !unit) return false;
  d.status = status;
  d.updatedAt = Date.now();
  post(op, { from: by, role: 'responder', unitId, text: `${unit.name}: ${status}`, lang: 'en', kind: 'ack', reportId: null, loc: null, simulated });
  if (status === 'done') {
    // the incident closes when the last unit working on it is done
    const others = op.dispatches.some((x) => x.incidentId === d.incidentId && x.status !== 'done');
    if (!others) resolve(op, d.incidentId);
  }
  return true;
}

export function broadcast(op: Op, text: string, lang: Lang) {
  post(op, { from: 'Command', role: 'officer', unitId: null, text, lang, kind: 'talk', reportId: null, loc: null, simulated: false });
  return true;
}

export function presence(op: Op, m: { name: string; role: Role; unitId: string | null; pos: LatLng | null }) {
  if (!m.name) return;
  op.members.set(m.name, { ...m, lastSeen: Date.now() });
}

/** Start clean: every request and message goes. The zone, its places, teams and people stay. */
export function clearAll(op: Op) {
  Object.assign(op, { reports: [], incidents: [], dispatches: [], messages: [] });
  op.places = op.places.filter((p) => p.source !== 'heard'); // only made up for those requests
  for (const u of op.units) Object.assign(u, { status: 'idle', pos: u.base });
  // what has been received stays known, so a phone or radio sending again brings nothing back
}

// ---------- simulation ----------

export function setSim(op: Op, patch: { running?: boolean; speed?: number; restart?: boolean }) {
  const now = Date.now();
  if (patch.restart) {
    // play the scenario again from an empty operation
    Object.assign(op, { reports: [], incidents: [], dispatches: [], messages: [] });
    op.members.clear();
    op.seen.clear();
    op.sim = { running: true, done: false, speed: op.sim?.speed ?? 1, clock: 0, last: now, next: 0 };
    return true;
  }
  if (!op.scenario.script.length) return false;
  if (!op.sim) {
    op.sim = { running: true, done: false, speed: 1, clock: 0, last: now, next: 0 };
    return true;
  }
  tick(op); // settle the clock at the old speed first
  if (patch.running != null) op.sim.running = patch.running && !op.sim.done;
  if (patch.speed) op.sim.speed = Math.min(8, Math.max(0.5, patch.speed));
  op.sim.last = now;
  return true;
}

function play(op: Op, e: SimEvent) {
  if ('say' in e) {
    const unit = unitByName(op, e.unit);
    const at = findPlace(op, e.at)?.at ?? ll(op.scenario.center);
    // spread speakers a little around the named place, the way real phones would be
    const j = (n: number) => (((op.seq * 37 + n * 17) % 11) - 5) * 0.00011;
    const gps = { lat: at.lat + j(1), lng: at.lng + j(2) };
    const who: Speaker = { from: e.from, role: e.role, unitId: unit?.id ?? null, lang: e.lang, gps, simulated: true };
    op.members.set(e.from, { name: e.from, role: e.role, unitId: unit?.id ?? null, pos: gps, lastSeen: Date.now() });
    // simulated speech goes through the same rules as a real phone
    const names = op.places.map((p) => p.name);
    const intent = intentOf(e.say, names);
    if (intent !== 'report' && follow(op, who, { text: e.say })) return;
    if (intent === 'report') addReport(op, who, `sim-${op.seq}`, e.say, { ...extract(e.say, names), ...(saysWarning(e.say) ? { warning: true } : {}) }, []);
    else post(op, { ...who, text: e.say, kind: 'talk', reportId: null, loc: gps });
  } else if ('dispatch' in e) {
    const unit = unitByName(op, e.dispatch);
    const inc = op.incidents.find((i) => i.status === 'open' && !i.dupOf && i.fields.landmark === e.to);
    if (unit && inc) dispatch(op, inc.id, unit.id, true);
  } else {
    const unit = unitByName(op, e.ack);
    if (unit) ack(op, unit.id, e.status, unit.name, true);
  }
}

function tick(op: Op) {
  const sim = op.sim;
  if (!sim || !sim.running) return;
  const now = Date.now();
  sim.clock += ((now - sim.last) / 1000) * sim.speed;
  sim.last = now;
  const script = op.scenario.script;
  while (sim.next < script.length && script[sim.next].t <= sim.clock) play(op, script[sim.next++]);
  if (sim.next >= script.length) {
    sim.running = false;
    sim.done = true;
  }
}

// ---------- snapshot ----------

export function snapshot(op: Op, host: string | null, proto: string): Snapshot {
  tick(op);
  const now = Date.now();

  // Counters use confirmed, open incidents only, so an unconfirmed duplicate
  // is not counted twice. Blocked routes come from every open report.
  const open = op.incidents.filter((i) => i.status === 'open');
  const queue = open.filter((i) => !i.dupOf);
  const sum = (pick: (f: Fields) => number | null) => queue.reduce((n, i) => n + (pick(i.fields) ?? 0), 0);
  const withNeed = (ns: Need[]) => queue.filter((i) => i.fields.needs.some((n) => ns.includes(n))).length;

  const totals: Snapshot['totals'] = {};
  for (const i of queue)
    for (const n of i.fields.needs) {
      const t = (totals[n] ??= { qty: 0, places: 0 });
      t.qty += i.fields.qty[n] ?? 0;
      t.places += 1;
    }

  const blocked = new Set(open.flatMap((i) => i.fields.blocked));
  const reported = new Set(op.incidents.map((i) => i.fields.landmark));
  const places = op.places.map((p) => ({
    name: p.name,
    at: p.at,
    source: p.source,
    state: blocked.has(p.name) ? ('blocked' as const) : reported.has(p.name) ? ('reported' as const) : ('unchecked' as const),
  }));

  const members = [...op.members.values()].filter((m) => now - m.lastSeen < 120_000 || op.sim);

  const units: Unit[] = op.units.map((u) => {
    const d = activeDispatch(op, u.id);
    const inc = d && op.incidents.find((i) => i.id === d.incidentId);
    let pos = u.base;
    if (d && inc) {
      if (d.status === 'reached') pos = { lat: inc.loc.lat + 0.0003, lng: inc.loc.lng + 0.0003 };
      else if (d.status === 'on the way') pos = { lat: (u.base.lat + inc.loc.lat) / 2, lng: (u.base.lng + inc.loc.lng) / 2 };
    }
    // a real phone on this unit reports where the unit actually is
    const live = [...op.members.values()].find((m) => m.unitId === u.id && m.pos && now - m.lastSeen < 30_000 && !op.sim);
    return { ...u, pos: live?.pos ?? pos, status: d?.status ?? 'idle' };
  });

  const port = host?.split(':')[1] ?? '3000';
  const phoneUrls = Object.values(os.networkInterfaces())
    .flat()
    .filter((n) => n && n.family === 'IPv4' && !n.internal)
    .map((n) => `${proto}://${n!.address}:${port}/m?code=${op.code}`);

  return {
    code: op.code,
    zone: op.zone,
    hasScript: op.scenario.script.length > 0,
    name: op.name,
    scenarioId: op.scenario.id,
    center: ll(op.scenario.center),
    zoom: op.scenario.zoom,
    createdAt: op.createdAt,
    now,
    quietAfterSec: op.quietAfterSec,
    reports: op.reports,
    incidents: [...op.incidents].sort((a, b) => a.priority - b.priority || a.createdAt - b.createdAt),
    dispatches: op.dispatches,
    units,
    messages: op.messages.slice(-80),
    members,
    places,
    mapPlaces: op.mapPlaces,
    counters: {
      critical: queue.filter((i) => i.priority === 1).reduce((n, i) => n + (i.fields.critical ?? i.fields.people ?? 1), 0),
      people: sum((f) => f.people),
      families: sum((f) => f.families),
      medical: withNeed(MEDICAL),
      food: withNeed(['food']),
      water: withNeed(['water']),
      blocked: blocked.size,
      unchecked: places.filter((p) => p.source === 'scenario' && p.state === 'unchecked').length,
      resolved: op.incidents.filter((i) => i.status === 'resolved').length,
    },
    totals,
    sim: op.sim && { running: op.sim.running, done: op.sim.done, speed: op.sim.speed, step: op.sim.next, steps: op.scenario.script.length },
    phoneUrls,
  };
}
