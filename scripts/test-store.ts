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

const open = (id: ScenarioId, simulate = false, custom?: Parameters<typeof createOp>[2]): Op => {
  const code = createOp(id, simulate, custom);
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
const withClock = (fn: (advance: (seconds: number) => void) => void) => {
  let now = realNow();
  Date.now = () => now;
  try {
    fn((seconds) => { now += seconds * 1000; });
  } finally {
    Date.now = realNow;
  }
};

const at = (lat: number, lng: number): LatLng => ({ lat, lng });

// ---------- 1. operations ----------

for (const s of SCENARIOS) {
  const code = createOp(s.id, false);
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
  eq(`${s.id} zone`, sn.zone, { center: at(s.center[0], s.center[1]), radius: s.id === 'fire' ? 800 : 2500 });
  eq(`${s.id} has a script but is not simulated`, [sn.hasScript, sn.sim], [true, null]);
  eq(`${s.id} starts empty`, [sn.reports.length, sn.incidents.length, sn.dispatches.length, sn.messages.length], [0, 0, 0, 0]);
  eq(`${s.id} places all unchecked`, sn.counters.unchecked, s.places.length);
  eq(`${s.id} listed`, listOps().filter((o) => o.code === code).map((o) => [o.scenarioId, o.incidents, o.reports, o.simulated]), [[s.id, 0, 0, false]]);
}
eq('unknown scenario gives no operation', createOp('tsunami' as ScenarioId, false), null);
eq('unknown code gives no operation', getOp('????'), null);

{
  // an operation drawn by the officer: units move with the centre, no script
  const base = SCENARIOS.find((s) => s.id === 'flood')!;
  const op = open('flood', true, { name: 'Test Town, Somewhere', center: at(10, 76), radius: 1200 });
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
  const op = open('cyclone');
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
  const a = open('flood', false, { name: 'A', center: at(10, 76), radius: 1000 });
  const b = open('flood', false, { name: 'B', center: at(10.005, 76), radius: 1000 });
  const mine = (pos: LatLng) => nearby(pos).map((o) => o.code).filter((c) => c === a.code || c === b.code);
  eq('nearby: inside both, nearest first', mine(at(10.004, 76)), [b.code, a.code]);
  eq('nearby: inside one only', mine(at(9.995, 76)), [a.code]);
  eq('nearby: outside both', mine(at(10.02, 76)), []);
  setZone(a, a.zone.center, 0, [at(9.99, 75.99), at(10.01, 75.99), at(10.01, 76), at(10, 76), at(10, 76.01), at(9.99, 76.01)]);
  eq('nearby: inside a drawn zone', mine(at(9.995, 76.005)), [a.code]);
  eq('nearby: in the cut-away corner of a drawn zone', mine(at(10.009, 76.009)), []);
}

// ---------- 3. say ----------

{
  const op = open('cyclone');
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
  const where = open('cyclone');
  eq('placed at the phone', report(where, { landmark: 'Harbour Road' }, { gps: at(16.2, 81.15) }).loc, at(16.2, 81.15));
  eq('placed at the named place', report(where, { landmark: 'bandar fort' }).loc, at(16.176, 81.147));
  eq('placed at the unit', report(where, {}, { unitId: 'U5' }).loc, at(16.197, 81.13));
  eq('placed at the centre', report(where, { landmark: 'Nowhere Known' }).loc, at(16.1905, 81.1445));

  // the channel keeps the last 300 messages and a snapshot carries the last 80
  const chatty = open('fire');
  for (let i = 1; i <= 310; i++) broadcast(chatty, `message ${i}`, 'en');
  eq('channel is capped at 300', [chatty.messages.length, chatty.messages[0].text], [300, 'message 11']);
  const sn = snap(chatty);
  eq('snapshot carries the last 80', [sn.messages.length, sn.messages[0].text, sn.messages[79].text], [80, 'message 231', 'message 310']);
}

// ---------- 4. duplicates ----------

{
  const op = open('cyclone');
  const a = report(op, { landmark: 'Fishermen Colony', people: 5, needs: ['water'], qty: { water: 10 }, urgency: 'medium' });
  const b = report(op, { landmark: 'fishermen colony', people: 7, needs: ['water'], qty: { water: 4 }, urgency: 'medium' });
  eq('same place name (any case) is flagged', [a.dupOf, b.dupOf], [null, a.id]);
  eq('flagging keeps both incidents and both reports', [op.incidents.length, op.reports.length], [2, 2]);
  let sn = snap(op);
  eq('flagged duplicate is not counted twice', [sn.counters.people, sn.counters.water, sn.totals.water], [5, 1, { qty: 10, places: 1 }]);
  eq('flagged duplicate is not listed twice', listOps().find((o) => o.code === op.code)?.incidents, 1);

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
  const op = open('flood');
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

console.log(failed ? `\n${failed} of ${checks} FAILED` : `\nall passed (${checks} checks)`);
process.exit(failed ? 1 : 0);
