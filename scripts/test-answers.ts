// npx tsx scripts/test-answers.ts — checks the officer's question answers against a
// small hand-made operation. No test framework needed.
import { answer } from '../lib/answers';
import type { Fields, Incident, Snapshot, Unit } from '../lib/types';

let failed = 0;
const eq = (label: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  if (!ok || process.argv.includes('-v')) console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : `\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`}`);
};
/** The answer to `q` must contain every one of `parts` (and none of `not`). */
const has = (q: string, parts: string[], not: string[] = [], s = snap) => {
  const a = answer(q, s);
  if (process.argv.includes('--dump')) console.log(`  ${q}\n      ${a}`);
  eq(`"${q}" mentions ${parts.join(' | ')}`, parts.filter((p) => !a.includes(p)), []);
  if (not.length) eq(`"${q}" leaves out ${not.join(' | ')}`, not.filter((p) => a.includes(p)), []);
};

const at = { lat: 16.5, lng: 80.6 };
const fields = (f: Partial<Fields>): Fields => ({ landmark: null, people: null, families: null, critical: null, needs: [], qty: {}, blocked: [], urgency: 'medium', ...f });
const inc = (id: string, priority: Incident['priority'], f: Partial<Fields>, more: Partial<Incident> = {}): Incident => ({
  id, reportIds: [`r-${id}`], fields: fields(f), priority, loc: at, located: true, dupOf: null, status: 'open', createdAt: 1000, title: '', warning: false, updates: [], maybe: null, ...more,
});
const unit = (id: string, name: string, kind: Unit['kind'], status: Unit['status']): Unit => ({ id, name, kind, base: at, pos: at, status });
const member = (name: string, role: 'responder' | 'volunteer' | 'victim') => ({ name, role, unitId: null, pos: at, lastSeen: 0 });

const snap: Snapshot = {
  code: 'TEST', widgets: [], active: true, clearedAt: null, zone: { center: at, radius: 3000 }, hasScript: false, telegram: { ready: false, on: false, bot: null, error: null, followers: 0, last: null }, name: 'Test flood', scenarioId: 'flood',
  center: at, zoom: 13, createdAt: 0, now: 0, quietAfterSec: 120, board: null, reports: [], messages: [], sim: null, phoneUrls: [],
  incidents: [
    inc('i1', 1, { landmark: 'Singh Nagar', people: 12, critical: 2, needs: ['rescue', 'stretcher', 'boat'], qty: { stretcher: 2 }, blocked: ['Canal Road'], urgency: 'critical' }),
    inc('i2', 3, { landmark: 'Krishna Lanka', families: 5, needs: ['water', 'food'], qty: { water: 40 } }),
    inc('i3', 2, { landmark: 'Ramalingeswara Nagar', people: 9, needs: ['rescue'] }, { dupOf: 'i1' }),
    inc('i4', 2, { landmark: 'Bhavanipuram', people: 30, needs: ['oxygen'] }, { status: 'resolved' }),
  ],
  dispatches: [{ id: 'd1', unitId: 'u1', incidentId: 'i1', instruction: '', status: 'on the way', createdAt: 0, updatedAt: 0 }],
  units: [
    unit('u1', 'Boat 1', 'boat', 'on the way'),
    unit('u2', 'Ambulance 108', 'ambulance', 'idle'),
    unit('u3', 'NDRF Team A', 'team', 'idle'),
  ],
  members: [member('Ravi', 'responder'), member('Sita', 'responder'), member('Anil', 'volunteer'), member('Lakshmi', 'victim'), member('Gopal', 'victim'), member('Devi', 'victim')],
  places: [
    { name: 'Singh Nagar', at, state: 'reported', source: 'scenario' },
    { name: 'Canal Road', at, state: 'blocked', source: 'scenario' },
    { name: 'Payakapuram', at, state: 'unchecked', source: 'scenario' },
    { name: 'Kedareswarapet', at, state: 'unchecked', source: 'scenario' },
  ],
  mapPlaces: 'none',
  // As the server computes them: open, non-duplicate incidents only (i1 and i2).
  counters: { critical: 2, people: 12, families: 5, medical: 0, food: 1, water: 1, blocked: 1, unchecked: 2, resolved: 1 },
  totals: { rescue: { qty: 0, places: 1 }, stretcher: { qty: 2, places: 1 }, boat: { qty: 0, places: 1 }, water: { qty: 40, places: 1 }, food: { qty: 0, places: 1 } },
};

// The same operation with nothing in it: every answer must say "none" plainly.
const empty: Snapshot = {
  ...snap, incidents: [], dispatches: [], members: [], places: [], totals: {},
  units: snap.units.map((u) => ({ ...u, status: 'idle' as const })),
  counters: { critical: 0, people: 0, families: 0, medical: 0, food: 0, water: 0, blocked: 0, unchecked: 0, resolved: 0 },
};

// head counts
has('How many critical?', ['2 people are critical', '1 priority 1 incident', 'Singh Nagar']);
has('how many people need help', ['12 people', '5 families', '2 open incidents'], ['9', '30']);
has('How many families?', ['5 families']);

// needs
has('What do we need?', ['water 40 litres', 'stretcher 2', 'food', 'boat'], ['oxygen', '×']);
has('how much water', ['water 40 litres', '1 place']);
has('How many stretchers?', ['stretcher 2', '1 place'], ['×']);
has('do we need oxygen', ['No open incident', 'oxygen']);
has('how much food is needed', ['1 place', 'No quantity']);

// units
has('Which units are free?', ['2 units of 3', 'Ambulance 108', 'NDRF Team A'], ['Boat 1']);
has('which units are busy', ['1 unit of 3', 'Boat 1 is on the way to Singh Nagar'], ['Ambulance 108']);
has('Where is Boat 1?', ['Boat 1 is on the way to Singh Nagar']);
has('What is ambulance 108 doing?', ['Ambulance 108 is free']);
has('how many units do we have', ['3 units', '2 free', '1 busy']);

// routes and areas
has('Which roads are blocked?', ['1 route', 'Canal Road']);
has('which areas are unchecked', ['2 areas', 'Payakapuram', 'Kedareswarapet'], ['Singh Nagar']);

// incidents
has('How many incidents are open?', ['2 open incidents', '1 at priority 1', '1 at priority 3', '1 resolved']);
has('What is the most urgent incident?', ['Singh Nagar', 'priority 1', '12 people', '2 critical', 'A unit is assigned']);
has('What is happening at Singh Nagar?', ['1 open incident', 'priority 1', '12 people', 'stretcher 2', 'Boat 1 is assigned']);
has('what is happening at krishna lanka', ['5 families', 'water 40 litres', 'No unit is assigned']);
has('What about Payakapuram?', ['has not been checked']);
has('is canal road blocked', ['Canal Road is reported blocked']);
has('anything at Bhavanipuram', ['1 incident there has been resolved']);
has('how many resolved', ['1 incident has been resolved', 'Bhavanipuram']);

// people on the ground
has('Who is active?', ['2 responders', '1 volunteer', '3 residents']);
has('how many volunteers', ['1 volunteer']);

// duplicates
has('Any duplicates?', ['1 likely duplicate', 'Ramalingeswara Nagar', 'Singh Nagar']);
has('what is waiting for a merge', ['1 likely duplicate']);

// anything else
has('What is the weather like?', ['Try asking', 'How many critical?']);
has('', ['Try asking']);

// nothing there: say so plainly
has('How many critical?', ['No one is reported critical'], [], empty);
has('how many people need help', ['No people'], [], empty);
has('What do we need?', ['Nothing is needed'], [], empty);
has('Which units are busy?', ['No units are busy'], [], empty);
has('Which roads are blocked?', ['No routes'], [], empty);
has('which areas are unchecked', ['No areas are unchecked'], [], empty);
has('How many incidents are open?', ['no open incidents'], [], empty);
has('most urgent', ['no open incidents'], [], empty);
has('Who is active?', ['Nobody is active'], [], empty);
has('Any duplicates?', ['no duplicates'], [], empty);
has('which units are free', ['3 units of 3'], [], empty);

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
