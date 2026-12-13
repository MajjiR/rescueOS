// npm test — drives the server state module (lib/store.ts) through its exported
// functions: operations, zones, reports, duplicates, dispatch, the simulation
// clock and the snapshot counters. No test framework needed.
import { EMPTY_FIELDS } from '../lib/extract';
import { SCENARIOS } from '../lib/scenarios';
import {
  ack, broadcast, createOp, dispatch, getOp, inZone, keepSeparate, listOps, merge, nearby, presence, resolve, say,
  setSim, setZone, snapshot, zoneFromPolygon,
} from '../lib/store';
import type { Fields, LatLng, SayInput, ScenarioId, Zone } from '../lib/types';

let failed = 0;
let checks = 0;
const eq = (label: string, got: unknown, want: unknown) => {
  checks++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  if (!ok || process.argv.includes('-v')) console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : `\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`}`);
};

// ---------- helpers ----------

type Op = NonNullable<ReturnType<typeof getOp>>;

const open = async (id: ScenarioId, simulate = false, custom?: Parameters<typeof createOp>[2]): Promise<Op> => {
  const code = await createOp(id, simulate, custom);
  if (!code) throw new Error(`createOp(${id}) returned null`);
  const op = getOp(code);
  if (!op) throw new Error(`getOp(${code}) returned null`);
  return op;
};

const F = (p: Partial<Fields> = {}): Fields => ({ ...EMPTY_FIELDS, needs: [], qty: {}, blocked: [], ...p });

let client = 0;
const input = (p: Partial<SayInput> = {}): SayInput => ({
  clientId: `c${++client}`, from: 'Tester', role: 'responder', unitId: null, text: 'test', lang: 'en', gps: null, kind: 'talk', ...p,
});
/** Send a confirmed report; returns the incident it created. */
const report = (op: Op, fields: Partial<Fields>, extra: Partial<SayInput> = {}) => {
  say(op, input({ kind: 'report', fields: F(fields), ...extra }));
  return op.incidents[op.incidents.length - 1];
};
const snap = (op: Op) => snapshot(op, null, 'http');

/** Run with Date.now replaced by a clock the test moves by hand. */
const realNow = Date.now;
const withClock = async (fn: (advance: (seconds: number) => void) => void | Promise<void>) => {
  let now = realNow();
  Date.now = () => now;
  try {
    await fn((seconds) => { now += seconds * 1000; });
  } finally {
    Date.now = realNow;
  }
};

const at = (lat: number, lng: number): LatLng => ({ lat, lng });

async function main() {
// ---------- 1. operations ----------

for (const s of SCENARIOS) {
  const code = await createOp(s.id, false);
  eq(`${s.id} code is 4 characters`, typeof code === 'string' && /^[A-HJ-NP-Z2-9]{4}$/.test(code), true);
  const op = getOp(code!)!;
  eq(`${s.id} getOp ignores case`, getOp(code!.toLowerCase()) === op, true);
  const sn = snap(op);
  eq(`${s.id} snapshot code`, sn.code, code);
  eq(`${s.id} scenario id`, sn.scenarioId, s.id);
  eq(`${s.id} unit names`, sn.units.map((u) => u.name), s.units.map((u) => u.name));
  eq(`${s.id} unit ids`, sn.units.map((u) => u.id), s.units.map((_, i) => `U${i + 1}`));
  eq(`${s.id} units all idle`, sn.units.every((u) => u.status === 'idle'), true);
  eq(`${s.id} units at base`, sn.units.map((u) => u.pos), s.units.map((u) => at(u.at[0], u.at[1])));
  eq(`${s.id} zone`, sn.zone, { center: at(s.center[0], s.center[1]), radius: s.radius ?? (s.id === 'fire' ? 800 : s.id === 'crowd' ? 500 : 2500) });
  eq(`${s.id} is not simulated`, [sn.hasScript, sn.sim], [s.script.length > 0, null]);
  eq(`${s.id} starts empty`, [sn.reports.length, sn.incidents.length, sn.dispatches.length, sn.messages.length], [0, 0, 0, 0]);
  eq(`${s.id} places all unchecked`, sn.counters.unchecked, s.places.length);
  eq(`${s.id} listed`, (await listOps()).filter((o) => o.code === code).map((o) => [o.scenarioId, o.incidents, o.reports, o.simulated]), [[s.id, 0, 0, false]]);
}
eq('unknown scenario gives no operation', await createOp('tsunami' as ScenarioId, false), null);
eq('unknown code gives no operation', getOp('????'), null);

{
  // an operation drawn by the officer: units move with the centre, no script
  const base = SCENARIOS.find((s) => s.id === 'flood')!;
  const op = await open('flood', true, { name: 'Test Town, Somewhere', center: at(10, 76), radius: 1200 });
  const sn = snap(op);
  eq('custom zone', sn.zone, { center: at(10, 76), radius: 1200 });
  eq('custom name', sn.name, 'Flash flood · Test Town');
  eq('custom has no script, so no simulation', [sn.hasScript, sn.sim], [false, null]);
  eq('custom keeps the kinds of unit', sn.units.map((u) => u.kind), base.units.map((u) => u.kind));
  eq('custom units placed around the new centre', sn.units.map((u) => u.pos),
    base.units.map((u) => at(10 + (u.at[0] - base.center[0]), 76 + (u.at[1] - base.center[1]))));
  eq('setSim does nothing without a script', setSim(op, { running: true }), false);
}

// ---------- 2. zones ----------

{
  const circle: Zone = { center: at(16, 80), radius: 1000 };
  eq('circle: centre is inside', inZone(at(16, 80), circle), true);
  eq('circle: ~880 m north is inside', inZone(at(16.008, 80), circle), true);
  eq('circle: ~1100 m north is outside', inZone(at(16.01, 80), circle), false);
  eq('circle: ~1070 m east is outside', inZone(at(16, 80.01), circle), false);

  eq('polygon: two points rejected', zoneFromPolygon([at(1, 1), at(2, 2)]), null);
  eq('polygon: empty rejected', zoneFromPolygon([]), null);
  eq('polygon: not an array rejected', zoneFromPolygon('1,2;3,4;5,6'), null);
  eq('polygon: null rejected', zoneFromPolygon(null), null);
  eq('polygon: text coordinate rejected', zoneFromPolygon([at(1, 1), { lat: 'x', lng: 2 }, at(3, 3)]), null);
  eq('polygon: NaN rejected', zoneFromPolygon([at(1, 1), at(NaN, 2), at(3, 3)]), null);
  eq('polygon: missing point rejected', zoneFromPolygon([at(1, 1), null, at(3, 3)]), null);
  eq('polygon: 81 points rejected', zoneFromPolygon(Array.from({ length: 81 }, (_, i) => at(1 + i * 0.001, 1))), null);

  // An L: the square (0,0)-(2,2) with its top-right quarter cut away.
  const xy = (x: number, y: number) => at(12 + y * 0.01, 77 + x * 0.01);
  const L = [xy(0, 0), xy(0, 2), xy(1, 2), xy(1, 1), xy(2, 1), xy(2, 0)];
  const zone = zoneFromPolygon(L.map((p) => ({ ...p, extra: 'ignored' })));
  eq('polygon: accepted, points copied', zone?.polygon, L);
  eq('polygon: centre is the mean of the points', [zone!.center.lat.toFixed(6), zone!.center.lng.toFixed(6)], ['12.010000', '77.010000']);
  eq('polygon: surrounding circle holds every point', L.every((p) => inZone(p, { center: zone!.center, radius: zone!.radius })), true);
  eq('polygon: surrounding circle is at least 200 m', zoneFromPolygon([at(12, 77), at(12.0001, 77), at(12, 77.0001)])?.radius, 200);
  eq('concave: inside the upright', inZone(xy(0.5, 1.5), zone!), true);
  eq('concave: inside the foot', inZone(xy(1.5, 0.5), zone!), true);
  eq('concave: inside the corner', inZone(xy(0.5, 0.5), zone!), true);
  eq('concave: the cut-away quarter is outside', inZone(xy(1.5, 1.5), zone!), false);
  eq('concave: beyond the bounding box is outside', inZone(xy(3, 1), zone!), false);
  eq('concave: below the bounding box is outside', inZone(xy(0.5, -0.5), zone!), false);

  // circle -> polygon -> circle
  const op = await open('cyclone');
  const start = op.zone;
  eq('setZone: starts as a circle', start.polygon, undefined);
  eq('setZone: bad polygon refused', setZone(op, start.center, 500, [at(1, 1), at(2, 2)]), false);
  eq('setZone: bad centre refused', setZone(op, { lat: NaN, lng: 1 }, 500), false);
  eq('setZone: refused changes leave the zone alone', op.zone, start);
  eq('setZone: polygon accepted', setZone(op, start.center, 500, L), true);
  eq('setZone: now a polygon', snap(op).zone, zone);
  eq('setZone: circle accepted', setZone(op, at(16.19, 81.14), 1000), true);
  eq('setZone: back to a circle', snap(op).zone, { center: at(16.19, 81.14), radius: 1000 });
  setZone(op, at(16.19, 81.14), 50);
  eq('setZone: radius has a floor of 200 m', op.zone.radius, 200);
  setZone(op, at(16.19, 81.14), 999_999);
  eq('setZone: radius has a ceiling of 50 km', op.zone.radius, 50_000);

  // nearby(): two operations 553 m apart in a place no other test uses
  const a = await open('flood', false, { name: 'A', center: at(10, 76), radius: 1000 });
  const b = await open('flood', false, { name: 'B', center: at(10.005, 76), radius: 1000 });
  const mine = async (pos: LatLng) => (await nearby(pos)).map((o) => o.code).filter((c) => c === a.code || c === b.code);
  eq('nearby: inside both, nearest first', await mine(at(10.004, 76)), [b.code, a.code]);
  eq('nearby: inside one only', await mine(at(9.995, 76)), [a.code]);
  eq('nearby: outside both', await mine(at(10.02, 76)), []);
  setZone(a, a.zone.center, 0, [at(9.99, 75.99), at(10.01, 75.99), at(10.01, 76), at(10, 76), at(10, 76.01), at(9.99, 76.01)]);
  eq('nearby: inside a drawn zone', await mine(at(9.995, 76.005)), [a.code]);
  eq('nearby: in the cut-away corner of a drawn zone', await mine(at(10.009, 76.009)), []);
}

// ---------- 3. say ----------

{
  const op = await open('cyclone');
  const first = input({ kind: 'report', text: 'Fishermen colony, five people, need water', fields: F({ landmark: 'Fishermen Colony', people: 5, needs: ['water'], urgency: 'medium' }), corrections: ['people'] });
  say(op, first);
  eq('report: one report, one incident, one message', [op.reports.length, op.incidents.length, op.messages.length], [1, 1, 1]);
  const [r] = op.reports, [inc] = op.incidents, [m] = op.messages;
  eq('report: linked to its incident', [r.incidentId, inc.reportIds], [inc.id, [r.id]]);
  eq('report: keeps what was said', [r.clientId, r.transcript, r.from, r.role, r.lang, r.corrections, r.simulated], [first.clientId, first.text, 'Tester', 'responder', 'en', ['people'], false]);
  eq('report: incident fields', inc.fields, F({ landmark: 'Fishermen Colony', people: 5, needs: ['water'], urgency: 'medium' }));
  eq('report: incident is open, priority 3, not a duplicate', [inc.status, inc.priority, inc.dupOf], ['open', 3, null]);
  eq('report: channel message', [m.kind, m.reportId, m.text, m.from, m.loc], ['report', r.id, first.text, 'Tester', r.loc]);

  say(op, first);
  say(op, { ...first, text: 'a retry with different words' });
  eq('same clientId is stored once', [op.reports.length, op.incidents.length, op.messages.length], [1, 1, 1]);

  say(op, input({ text: 'Command, wind is strong here', gps: at(16.18, 81.15) }));
  eq('talk: a message and no incident', [op.reports.length, op.incidents.length, op.messages.length], [1, 1, 2]);
  eq('talk: channel message', [op.messages[1].kind, op.messages[1].reportId, op.messages[1].text, op.messages[1].loc], ['talk', null, 'Command, wind is strong here', at(16.18, 81.15)]);

  say(op, input({ kind: 'report', text: 'a report nobody confirmed' }));
  eq('report without fields is only talk', [op.reports.length, op.incidents.length, op.messages[2].kind], [1, 1, 'talk']);

  eq('broadcast: accepted', broadcast(op, 'All units hold position', 'en'), true);
  const b = op.messages[3];
  eq('broadcast: from Command to everyone', [b.kind, b.from, b.role, b.unitId, b.text], ['talk', 'Command', 'officer', null, 'All units hold position']);

  // where a report goes on the map: phone GPS, else the named place, else the unit, else the centre
  const where = await open('cyclone');
  eq('placed at the phone', report(where, { landmark: 'Harbour Road' }, { gps: at(16.2, 81.15) }).loc, at(16.2, 81.15));
  eq('placed at the named place', report(where, { landmark: 'bandar fort' }).loc, at(16.176, 81.147));
  eq('placed at the unit', report(where, {}, { unitId: 'U5' }).loc, at(16.197, 81.13));
  eq('placed at the centre', report(where, {}).loc, at(16.1905, 81.1445));
  eq('a new name is not a real position', report(where, { landmark: 'Nowhere Known' }).located, false);

  // the channel keeps the last 300 messages and a snapshot carries the last 80
  const chatty = await open('fire');
  for (let i = 1; i <= 310; i++) broadcast(chatty, `message ${i}`, 'en');
  eq('channel is capped at 300', [chatty.messages.length, chatty.messages[0].text], [300, 'message 11']);
  const sn = snap(chatty);
  eq('snapshot carries the last 80', [sn.messages.length, sn.messages[0].text, sn.messages[79].text], [80, 'message 231', 'message 310']);
}

// ---------- 4. duplicates ----------

{
  const op = await open('cyclone');
  const a = report(op, { landmark: 'Fishermen Colony', people: 5, needs: ['water'], qty: { water: 10 }, urgency: 'medium' });
  const b = report(op, { landmark: 'fishermen colony', people: 7, needs: ['water'], qty: { water: 4 }, urgency: 'medium' });
  eq('same place name (any case) is flagged', [a.dupOf, b.dupOf], [null, a.id]);
  eq('flagging keeps both incidents and both reports', [op.incidents.length, op.reports.length], [2, 2]);
  let sn = snap(op);
  eq('flagged duplicate is not counted twice', [sn.counters.people, sn.counters.water, sn.totals.water], [5, 1, { qty: 10, places: 1 }]);
  eq('flagged duplicate is not listed twice', (await listOps()).find((o) => o.code === op.code)?.incidents, 1);

  // Fishermen Colony is at 16.179, 81.156; 0.0009 degrees of latitude is about 100 m
  const near = report(op, { people: 2 }, { gps: at(16.1799, 81.156) });
  eq('no place name, ~100 m away: flagged', near.dupOf, a.id);
  const far = report(op, { people: 3 }, { gps: at(16.1817, 81.156) });
  eq('no place name, ~300 m away: not flagged', far.dupOf, null);
  const other = report(op, { landmark: 'Chilakalapudi', people: 4 });
  eq('another place far away: not flagged', other.dupOf, null);
  sn = snap(op);
  eq('counters after five reports', [sn.counters.people, sn.incidents.length, sn.reports.length], [5 + 3 + 4, 5, 5]);

  eq('keepSeparate: unknown incident', keepSeparate(op, 'I999'), false);
  eq('keepSeparate: accepted', keepSeparate(op, near.id), true);
  eq('keepSeparate: flag cleared', near.dupOf, null);
  eq('keepSeparate: now counted on its own', snap(op).counters.people, 5 + 3 + 4 + 2);

  // a resolved incident no longer attracts duplicates
  eq('resolve: unknown incident', resolve(op, 'I999'), false);
  eq('resolve: accepted', [resolve(op, other.id), other.status], [true, 'resolved']);
  eq('same place as a resolved incident: not flagged', report(op, { landmark: 'Chilakalapudi', people: 1 }).dupOf, null);
}

// ---------- 5. merge ----------

{
  const op = await open('flood');
  const a = report(op, { landmark: 'Singh Nagar', people: 5, families: 2, needs: ['water', 'stretcher'], qty: { water: 10, stretcher: 1 }, urgency: 'medium' });
  const b = report(op, { landmark: 'Singh Nagar', people: 8, critical: 2, needs: ['stretcher', 'medicine'], qty: { water: 4, stretcher: 3 }, blocked: ['Budameru Bridge'], urgency: 'critical' });
  const c = report(op, { landmark: 'Singh Nagar', people: 6, needs: ['water'], qty: { water: 25 }, urgency: 'high' });
  const lone = report(op, { landmark: 'Kandrika', people: 1 });
  eq('merge: both later reports flagged against the first', [b.dupOf, c.dupOf, lone.dupOf], [a.id, a.id, null]);
  const reportIds = op.reports.map((r) => r.id);
  eq('merge: a dispatch to the duplicate is allowed', dispatch(op, b.id, 'U1'), true);

  eq('merge: unknown incident', merge(op, 'I999'), false);
  eq('merge: an incident that is not flagged', merge(op, lone.id), false);
  eq('merge: accepted', merge(op, b.id), true);
  eq('merge: child incident is gone', op.incidents.map((i) => i.id), [a.id, c.id, lone.id]);
  eq('merge: no report lost', op.reports.map((r) => r.id), reportIds);
  eq('merge: reports moved to the parent', [a.reportIds, op.reports.map((r) => r.incidentId)], [[reportIds[0], reportIds[1]], [a.id, a.id, c.id, lone.id]]);
  eq('merge: dispatch moved to the parent', op.dispatches.map((d) => d.incidentId), [a.id]);
  eq('merge: combined fields', a.fields, {
    landmark: 'Singh Nagar', people: 8, families: 2, critical: 2, needs: ['water', 'stretcher', 'medicine'],
    qty: { water: 10, stretcher: 3 }, blocked: ['Budameru Bridge'], urgency: 'critical',
  });
  eq('merge: priority follows the highest urgency', a.priority, 1);
  eq('merge: merging the same incident again fails', merge(op, b.id), false);

  eq('merge: a second duplicate', merge(op, c.id), true);
  eq('merge: three reports on one incident', [a.reportIds, op.incidents.length, op.reports.length], [reportIds.slice(0, 3), 2, 4]);
  eq('merge: quantities take the largest ask, people the largest count', [a.fields.qty, a.fields.people, a.fields.urgency], [{ water: 25, stretcher: 3 }, 8, 'critical']);
  const sn = snap(op);
  eq('merge: counters count the merged incident once', [sn.counters.people, sn.counters.critical, sn.totals.water, sn.totals.stretcher], [8 + 1, 2, { qty: 25, places: 1 }, { qty: 3, places: 1 }]);
}

// ---------- 6. dispatch and ack ----------

{
  const op = await open('flood');
  const inc = report(op, { landmark: 'Singh Nagar', people: 6, families: 2, critical: 1, needs: ['stretcher', 'water'], qty: { stretcher: 2, water: 10 }, blocked: ['Budameru Bridge'], urgency: 'critical' });
  const bare = report(op, {}, { gps: at(16.55, 80.65) });
  const before = op.messages.length;

  eq('dispatch: unknown unit', dispatch(op, inc.id, 'U99'), false);
  eq('dispatch: unknown incident', dispatch(op, 'I999', 'U1'), false);
  eq('dispatch: failures post nothing', [op.dispatches.length, op.messages.length], [0, before]);
  eq('ack: nothing to acknowledge yet', ack(op, 'U1', 'received', 'Suresh'), false);

  eq('dispatch: accepted', dispatch(op, inc.id, 'U1'), true);
  const want = 'NDRF Boat 1: go to Singh Nagar (16.5390, 80.6420). 6 people, 2 families, 1 critical. Needs: stretcher ×2, water ×10. Avoid Budameru Bridge.';
  const d = op.dispatches[0];
  eq('dispatch: record', [op.dispatches.length, d.unitId, d.incidentId, d.status, d.instruction], [1, 'U1', inc.id, 'dispatched', want]);
  const m = op.messages[op.messages.length - 1];
  eq('dispatch: channel message', [op.messages.length, m.kind, m.from, m.role, m.unitId, m.text, m.loc, m.simulated], [before + 1, 'dispatch', 'Command', 'officer', 'U1', want, inc.loc, false]);
  const unit = (id: string) => snap(op).units.find((u) => u.id === id)!;
  const base = unit('U1').base;
  eq('dispatch: unit shows as dispatched, still at base', [unit('U1').status, unit('U1').pos, unit('U2').status], ['dispatched', base, 'idle']);

  eq('dispatch: busy unit refused, even for another incident', [dispatch(op, inc.id, 'U1'), dispatch(op, bare.id, 'U1')], [false, false]);
  eq('dispatch: a second unit to the same incident', dispatch(op, inc.id, 'U2'), true);
  eq('dispatch: with nothing known, a plain instruction', [dispatch(op, bare.id, 'U3'), op.dispatches[2].instruction], [true, 'SDRF Team: go to the marked position (16.5500, 80.6500).']);

  eq('ack: unknown unit', ack(op, 'U99', 'received', 'Nobody'), false);
  eq('ack: idle unit', ack(op, 'U4', 'received', 'Nobody'), false);
  eq('ack: received', [ack(op, 'U1', 'received', 'Suresh'), d.status, unit('U1').status], [true, 'received', 'received']);
  const am = op.messages[op.messages.length - 1];
  eq('ack: channel message', [am.kind, am.from, am.role, am.unitId, am.text], ['ack', 'Suresh', 'responder', 'U1', 'NDRF Boat 1: received']);
  ack(op, 'U1', 'on the way', 'Suresh');
  eq('ack: on the way puts the unit halfway', [unit('U1').status, unit('U1').pos], ['on the way', at((base.lat + inc.loc.lat) / 2, (base.lng + inc.loc.lng) / 2)]);
  ack(op, 'U1', 'reached', 'Suresh');
  eq('ack: reached puts the unit beside the incident', [unit('U1').status, unit('U1').pos], ['reached', at(inc.loc.lat + 0.0003, inc.loc.lng + 0.0003)]);

  // two units on one incident: it closes when the last one is done
  eq('ack: first unit done', ack(op, 'U1', 'done', 'Suresh'), true);
  eq('ack: incident stays open while another unit works on it', [inc.status, snap(op).counters.resolved], ['open', 0]);
  eq('ack: the finished unit is idle again, back at base', [unit('U1').status, unit('U1').pos, unit('U2').status], ['idle', base, 'dispatched']);
  eq('ack: a finished unit has nothing left to acknowledge', ack(op, 'U1', 'reached', 'Suresh'), false);
  eq('ack: second unit done', ack(op, 'U2', 'done', 'Anil'), true);
  eq('ack: incident resolved', [inc.status, snap(op).counters.resolved], ['resolved', 1]);
  eq('ack: the other incident is untouched', [bare.status, unit('U3').status], ['open', 'dispatched']);

  eq('dispatch: resolved incident refused', dispatch(op, inc.id, 'U1'), false);
  eq('dispatch: a freed unit can go out again', dispatch(op, bare.id, 'U1'), true);
  ack(op, 'U3', 'done', 'SDRF');
  eq('ack: still open while the newly sent unit works', bare.status, 'open');
  ack(op, 'U1', 'done', 'Suresh');
  eq('ack: resolved when it finishes', [bare.status, snap(op).counters.resolved], ['resolved', 2]);
}

// ---------- 7. simulation ----------

for (const s of SCENARIOS.filter((x) => x.script.length)) {
  await withClock(async (advance) => {
    const steps = s.script.length;
    const last = s.script[steps - 1].t;
    const count = (key: 'say' | 'dispatch' | 'ack') => s.script.filter((e) => key in e).length;
    let sn: ReturnType<typeof snap> | null = null;
    let error: unknown = null;
    try {
      const op = await open(s.id, true);
      sn = snap(op);
      eq(`sim ${s.id}: starts running at step 0`, sn.sim, { running: true, done: false, speed: 1, step: 0, steps });
      eq(`sim ${s.id}: listed as simulated`, (await listOps()).find((o) => o.code === op.code)?.simulated, true);
      advance(last + 1);
      sn = snap(op);
    } catch (e) {
      error = e;
    }
    eq(`sim ${s.id}: nothing throws`, error === null ? null : String(error), null);
    if (!sn) return;
    eq(`sim ${s.id}: finished`, sn.sim, { running: false, done: true, speed: 1, step: steps, steps });
    eq(`sim ${s.id}: at least one report`, sn.reports.length > 0, true);
    eq(`sim ${s.id}: at least one incident, open or resolved`, sn.incidents.length > 0 && sn.incidents.every((i) => i.status === 'open' || i.status === 'resolved'), true);
    eq(`sim ${s.id}: every incident has its reports`, sn.incidents.reduce((n, i) => n + i.reportIds.length, 0), sn.reports.length);
    eq(`sim ${s.id}: one channel message per script line`, sn.messages.length, steps);
    eq(`sim ${s.id}: every scripted dispatch went out`, sn.dispatches.length, count('dispatch'));
    eq(`sim ${s.id}: every scripted acknowledgement landed`, sn.messages.filter((m) => m.kind === 'ack').length, count('ack'));
    eq(`sim ${s.id}: everything is marked simulated`, sn.messages.every((m) => m.simulated) && sn.reports.every((r) => r.simulated), true);
    eq(`sim ${s.id}: speakers appear as members`, sn.members.map((m) => m.name).sort(),
      [...new Set(s.script.flatMap((e) => ('say' in e ? [e.from] : [])))].sort());
  });
}
eq('Date.now restored after the simulations', Date.now, realNow);

await withClock(async (advance) => {
  // cyclone script lines are at t = 2, 8, 15, 22, 27, ...
  const op = await open('cyclone', true);
  const step = () => snap(op).sim!.step;
  advance(10);
  eq('sim: two lines played after 10 s', step(), 2);
  eq('sim: pause accepted', setSim(op, { running: false }), true);
  eq('sim: paused', snap(op).sim!.running, false);
  advance(1000);
  eq('sim: clock does not advance while paused', [step(), op.reports.length], [2, 2]);
  eq('sim: resume accepted', [setSim(op, { running: true }), snap(op).sim!.running], [true, true]);
  eq('sim: the pause is not counted on resume', step(), 2);
  advance(4);
  eq('sim: still before the third line at 14 s', step(), 2);
  advance(2);
  eq('sim: third line plays at 16 s', step(), 3);

  setSim(op, { speed: 2 });
  advance(3); // 16 s + 3 s at double speed = 22 s on the script clock
  eq('sim: double speed', [snap(op).sim!.speed, step()], [2, 4]);
  setSim(op, { speed: 100 });
  eq('sim: speed has a ceiling of 8', snap(op).sim!.speed, 8);
  setSim(op, { speed: 0.1 });
  eq('sim: speed has a floor of 0.5', snap(op).sim!.speed, 0.5);

  // restart: an empty operation, playing again from the first line
  setSim(op, { speed: 2 });
  presence(op, { name: 'Officer', role: 'officer', unitId: null, pos: null });
  eq('sim: there is data before the restart', [op.reports.length > 0, op.incidents.length > 0, op.messages.length > 0, op.members.size > 0], [true, true, true, true]);
  eq('sim: restart accepted', setSim(op, { restart: true }), true);
  const sn = snap(op);
  eq('sim: restart clears the data', [sn.reports.length, sn.incidents.length, sn.dispatches.length, sn.messages.length, sn.members.length], [0, 0, 0, 0, 0]);
  eq('sim: restart goes back to step 0 and keeps the speed', sn.sim, { running: true, done: false, speed: 2, step: 0, steps: op.scenario.script.length });
  eq('sim: units are idle again', sn.units.every((u) => u.status === 'idle'), true);
  advance(1);
  eq('sim: plays again after the restart', step(), 1);
  advance(60);
  const end = snap(op);
  eq('sim: plays to the end again', [end.sim!.done, end.sim!.step, end.reports.length > 0], [true, end.sim!.steps, true]);
  eq('sim: a finished script cannot be resumed', [setSim(op, { running: true }), snap(op).sim!.running, snap(op).sim!.done], [true, false, true]);

  // an operation created without the simulation can start it later
  const manual = await open('flood');
  eq('sim: started on request', [setSim(manual, { running: true }), snap(manual).sim?.running, snap(manual).sim?.step], [true, true, 0]);
  advance(3);
  eq('sim: and it plays', snap(manual).sim?.step, 1);
});

await withClock(async (advance) => {
  // presence: a real phone on a unit reports where the unit is
  const op = await open('flood');
  const base = snap(op).units[0].base;
  presence(op, { name: '', role: 'responder', unitId: 'U1', pos: at(1, 1) });
  eq('presence: a nameless member is ignored', snap(op).members.length, 0);
  presence(op, { name: 'Suresh', role: 'responder', unitId: 'U1', pos: at(16.54, 80.64) });
  presence(op, { name: 'Suresh', role: 'responder', unitId: 'U1', pos: at(16.5401, 80.6401) });
  let sn = snap(op);
  eq('presence: one member per name, latest position', sn.members.map((m) => [m.name, m.role, m.unitId, m.pos]), [['Suresh', 'responder', 'U1', at(16.5401, 80.6401)]]);
  eq('presence: the unit is where its phone is', sn.units[0].pos, at(16.5401, 80.6401));
  advance(31);
  sn = snap(op);
  eq('presence: after 30 s of silence the unit falls back to base', [sn.units[0].pos, sn.members.length], [base, 1]);
  advance(90);
  eq('presence: after two minutes the member drops off', snap(op).members.length, 0);
});

// ---------- 8. counters and totals ----------

{
  const op = await open('flood'); // seven places
  const a = report(op, { landmark: 'Singh Nagar', people: 6, families: 2, critical: 1, needs: ['stretcher', 'water'], qty: { stretcher: 2, water: 10 }, blocked: ['Budameru Bridge'], urgency: 'critical' });
  const b = report(op, { landmark: 'Vambay Colony', people: 40, needs: ['water', 'food'], qty: { water: 20 }, urgency: 'medium' });
  const c = report(op, { landmark: 'Kandrika', people: 3, needs: ['medical'], urgency: 'critical' });
  const d = report(op, { landmark: 'Vambay Colony', people: 45, families: 9, needs: ['water'], qty: { water: 99 }, blocked: ['Nunna Road'], urgency: 'high' });
  const e = report(op, { landmark: 'Payakapuram', people: 2, needs: ['stretcher'], qty: { stretcher: 5 } });
  resolve(op, e.id);
  eq('counters: only the repeat is flagged', [a.dupOf, b.dupOf, c.dupOf, d.dupOf, e.dupOf], [null, null, null, b.id, null]);

  const sn = snapshot(op, 'localhost:4000', 'https');
  eq('counters', sn.counters, {
    critical: 1 + 3, // a states one critical; c is critical with no count, so its 3 people
    people: 6 + 40 + 3, // not the flagged repeat, not the resolved one
    families: 2,
    medical: 2, // a (stretcher) and c
    food: 1,
    water: 2,
    blocked: 2, // Budameru Bridge, and Nunna Road from the flagged repeat
    unchecked: 1, // only Stadium Relief Camp
    resolved: 1,
  });
  eq('totals: needs asked for', Object.keys(sn.totals).sort(), ['food', 'medical', 'stretcher', 'water']);
  eq('totals: water', sn.totals.water, { qty: 30, places: 2 });
  eq('totals: stretcher', sn.totals.stretcher, { qty: 2, places: 1 });
  eq('totals: food asked for with no quantity', sn.totals.food, { qty: 0, places: 1 });
  eq('places', sn.places.map((p) => [p.name, p.state]), [
    ['Singh Nagar', 'reported'], ['Payakapuram', 'reported'], ['Vambay Colony', 'reported'], ['Budameru Bridge', 'blocked'],
    ['Kandrika', 'reported'], ['Nunna Road', 'blocked'], ['Stadium Relief Camp', 'unchecked'],
  ]);
  eq('incidents ordered by priority, then age', sn.incidents.map((i) => [i.id, i.priority]), [[a.id, 1], [c.id, 1], [d.id, 2], [b.id, 3], [e.id, 3]]);
  eq('phone links use the given protocol and port', sn.phoneUrls.every((u) => u.startsWith('https://') && u.endsWith(`:4000/m?code=${op.code}`)), true);
  eq('listed with confirmed incidents and all reports', (await listOps()).filter((o) => o.code === op.code).map((o) => [o.incidents, o.reports]), [[4, 5]]);

  // confirming the repeat as separate counts it; resolving the first removes it
  keepSeparate(op, d.id);
  resolve(op, a.id);
  const after = snap(op);
  eq('counters after changes', after.counters, { critical: 3, people: 40 + 3 + 45, families: 9, medical: 1, food: 1, water: 2, blocked: 1, unchecked: 2, resolved: 2 });
  eq('totals after changes', [after.totals.water, after.totals.stretcher], [{ qty: 119, places: 2 }, undefined]);
  eq('a place stays reported once its incident is resolved', after.places.find((p) => p.name === 'Singh Nagar')?.state, 'reported');
  eq('a route reopens once its incident is resolved', after.places.find((p) => p.name === 'Budameru Bridge')?.state, 'unchecked');
}

console.log(failed ? `\n${failed} of ${checks} FAILED` : `\nall passed (${checks} checks)`);
process.exit(failed ? 1 : 0);

}

main().catch((e) => { console.error(e); process.exit(1); });
