// Answers an officer's plain-English question from the live snapshot alone.
// Keyword matching only: no network and no AI, so it works offline and never invents a number.
// Every answer is a short sentence that can be read aloud.
import { needText } from './phrases';
import type { Incident, Need, Snapshot, Unit } from './types';

export const EXAMPLE_QUESTIONS = [
  'How many critical?',
  'What do we need?',
  'Which units are free?',
  'Which roads are blocked?',
];

/** Words an officer might use for each need. Checked in this order. */
const NEED_WORDS: [Need, RegExp][] = [
  ['water', /\bwater\b/],
  ['food', /\bfood\b|\bmeals?\b|\bpackets?\b/],
  ['stretcher', /\bstretchers?\b/],
  ['wheelchair', /\bwheel ?chairs?\b/],
  ['oxygen', /\boxygen\b/],
  ['medicine', /\bmedicines?\b|\bdrugs?\b|\btablets?\b/],
  ['blankets', /\bblankets?\b/],
  ['shelter', /\bshelters?\b|\btents?\b/],
  ['ambulance', /\bambulances?\b/],
  ['boat', /\bboats?\b/],
  ['airlift', /\bairlifts?\b|\bhelicopters?\b/],
  ['fire', /\bfire (crew|engine|team)s?\b/],
  ['medical', /\bmedical\b|\bdoctors?\b|\bmedics?\b/],
  ['rescue', /\brescue\b/],
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const isAre = (n: number) => (n === 1 ? 'is' : 'are');
const list = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
const placeOf = (i: Incident) => i.fields.landmark ?? (i.located ? 'a GPS position' : 'a place not given');
/** needText writes "stretcher ×2", which does not read aloud; say "stretcher 2" instead. */
const need = (n: Need, qty: number | undefined) => needText(n, qty || undefined, 'en').replace(' ×', ' ');

function describe(i: Incident): string {
  const f = i.fields;
  const who = [
    f.people != null ? plural(f.people, 'person', 'people') : '',
    f.families != null ? plural(f.families, 'family', 'families') : '',
    f.critical != null ? `${f.critical} critical` : '',
  ].filter(Boolean);
  const needs = f.needs.map((n) => need(n, f.qty[n]));
  return `priority ${i.priority}${who.length ? `, ${who.join(', ')}` : ''}, ${needs.length ? `needs ${list(needs)}` : 'no needs stated'}`;
}

function unitLine(u: Unit, snap: Snapshot): string {
  if (u.status === 'idle') return `${u.name} is free.`;
  const d = snap.dispatches.filter((x) => x.unitId === u.id && x.status !== 'done').pop();
  const inc = d && snap.incidents.find((i) => i.id === d.incidentId);
  const where = inc ? placeOf(inc) : 'its task';
  if (u.status === 'reached') return `${u.name} has reached ${where}.`;
  if (u.status === 'on the way') return `${u.name} is on the way to ${where}.`;
  return `${u.name} is assigned to ${where}, status ${u.status}.`;
}

export function answer(question: string, snap: Snapshot): string {
  const q = norm(question);
  const has = (re: RegExp) => re.test(q);
  /** Is this unit or place named in the question? (A name with no Latin letters cannot be matched.) */
  const mentions = (name: string) => !!norm(name) && ` ${q} `.includes(` ${norm(name)} `);
  const open = snap.incidents.filter((i) => i.status === 'open' && !i.dupOf);
  const examples = `Try asking: ${EXAMPLE_QUESTIONS.join(' ')}`;
  if (!q) return `Ask a question about this operation. ${examples}`;

  // Duplicates waiting for the officer to merge or keep separate.
  if (has(/\bduplicates?\b|\bmerge\b|\bsame incident\b/)) {
    const dups = snap.incidents.filter((i) => i.status === 'open' && i.dupOf);
    if (!dups.length) return 'There are no duplicates waiting for a merge decision.';
    const pairs = dups.map((d) => {
      const target = snap.incidents.find((i) => i.id === d.dupOf);
      return target ? `${placeOf(d)}, likely the same as ${placeOf(target)}` : placeOf(d);
    });
    return `${plural(dups.length, 'likely duplicate')} ${isAre(dups.length)} waiting for a merge decision: ${pairs.join('; ')}.`;
  }

  // A unit named in the question: "where is boat 1", "what is ambulance 108 doing".
  const named = snap.units.filter((u) => mentions(u.name));
  if (named.length) return named.map((u) => unitLine(u, snap)).join(' ');

  // Units: free and busy.
  const aboutUnits = has(/\bunits?\b|\bteams?\b|\bboats?\b|\bambulances?\b|\bhelicopters?\b|\bfire engines?\b|\bcrews?\b|\bwho\b/);
  const free = snap.units.filter((u) => u.status === 'idle');
  const busy = snap.units.filter((u) => u.status !== 'idle');
  if (aboutUnits && has(/\bfree\b|\bidle\b|\bavailable\b|\bspare\b/)) {
    if (!snap.units.length) return 'There are no units in this operation.';
    if (!free.length) return `No units are free. All ${snap.units.length} are on a task.`;
    return `${plural(free.length, 'unit')} of ${snap.units.length} ${isAre(free.length)} free: ${list(free.map((u) => u.name))}.`;
  }
  if (aboutUnits && has(/\bbusy\b|\bdoing\b|\btasks?\b|\bdispatched\b|\bassigned\b|\bgoing\b|\bon the way\b|\bdeployed\b/)) {
    if (!busy.length) return `No units are busy. All ${snap.units.length} are free.`;
    return `${plural(busy.length, 'unit')} of ${snap.units.length} ${isAre(busy.length)} busy. ${busy.map((u) => unitLine(u, snap)).join(' ')}`;
  }
  if (has(/\bunits?\b/)) {
    if (!snap.units.length) return 'There are no units in this operation.';
    return `There are ${plural(snap.units.length, 'unit')}: ${free.length} free and ${busy.length} busy.${busy.length ? ` ${busy.map((u) => unitLine(u, snap)).join(' ')}` : ''}`;
  }

  // A place named in the question: "what is happening at Singh Nagar".
  const names = new Set<string>();
  for (const i of snap.incidents) if (i.fields.landmark) names.add(i.fields.landmark);
  for (const p of snap.places) names.add(p.name);
  const place = [...names].sort((a, b) => b.length - a.length).find(mentions);
  if (place) {
    const here = (i: Incident) => i.fields.landmark === place;
    const parts: string[] = [];
    const at = open.filter(here);
    if (at.length === 1) parts.push(`${place} has 1 open incident: ${describe(at[0])}.`);
    else if (at.length) parts.push(`${place} has ${at.length} open incidents. ${at.map((i) => `One is ${describe(i)}.`).join(' ')}`);
    const units = at.flatMap((i) => snap.dispatches.filter((d) => d.incidentId === i.id && d.status !== 'done'))
      .map((d) => snap.units.find((u) => u.id === d.unitId)?.name)
      .filter((n): n is string => !!n);
    if (at.length) parts.push(units.length ? `${list([...new Set(units)])} ${units.length === 1 ? 'is' : 'are'} assigned.` : 'No unit is assigned yet.');
    const resolved = snap.incidents.filter((i) => i.status === 'resolved' && here(i)).length;
    if (resolved) parts.push(`${plural(resolved, 'incident')} there ${resolved === 1 ? 'has' : 'have'} been resolved.`);
    const state = snap.places.find((p) => p.name === place)?.state;
    if (state === 'blocked') parts.push(`${place} is reported blocked.`);
    if (state === 'unchecked') parts.push(`${place} has not been checked yet.`);
    if (!parts.length) parts.push(`Nothing is open at ${place}.`);
    return parts.join(' ');
  }

  // Blocked routes and unchecked areas.
  if (has(/\bunchecked\b|\bnot (been )?checked\b|\bunvisited\b|\bnot (been )?visited\b|\bno reports?\b/)) {
    const un = snap.places.filter((p) => p.state === 'unchecked').map((p) => p.name);
    return un.length ? `${plural(un.length, 'area')} ${isAre(un.length)} unchecked: ${list(un)}.` : 'No areas are unchecked.';
  }
  if (has(/\bblock(ed|ages?)?\b|\broads?\b|\broutes?\b|\bclosed\b/)) {
    const blocked = new Set(snap.places.filter((p) => p.state === 'blocked').map((p) => p.name));
    for (const i of snap.incidents) if (i.status === 'open') for (const b of i.fields.blocked) blocked.add(b);
    return blocked.size
      ? `${plural(blocked.size, 'route')} ${isAre(blocked.size)} blocked: ${list([...blocked])}.`
      : 'No routes are reported blocked.';
  }

  // Who is active.
  if (has(/\bresponders?\b|\brescuers?\b|\bvolunteers?\b|\bresidents?\b|\bvictims?\b|\bactive\b|\bmembers?\b|\bonline\b|\bon the ground\b/)) {
    const count = (role: string) => snap.members.filter((m) => m.role === role).length;
    const r = count('responder');
    const v = count('volunteer');
    const res = count('victim');
    if (!r && !v && !res) return 'Nobody is active in this operation right now.';
    return `${plural(r, 'responder')}, ${plural(v, 'volunteer')} and ${plural(res, 'resident')} are active.`;
  }

  // Head counts.
  if (has(/\bcritical(ly)?\b/)) {
    const p1 = open.filter((i) => i.priority === 1);
    if (!snap.counters.critical) return 'No one is reported critical.';
    return `${plural(snap.counters.critical, 'person', 'people')} ${isAre(snap.counters.critical)} critical, across ${plural(p1.length, 'priority 1 incident')}${p1.length ? `: ${list(p1.map(placeOf))}` : ''}.`;
  }
  if (has(/\bfamil(y|ies)\b/)) {
    return snap.counters.families
      ? `${plural(snap.counters.families, 'family', 'families')} need help, across ${plural(open.length, 'open incident')}.`
      : 'No families are reported in open incidents.';
  }

  // One named need: "how much water", "how many stretchers".
  const asked = NEED_WORDS.find(([, re]) => re.test(q))?.[0];
  if (asked) {
    const t = snap.totals[asked];
    const label = needText(asked, undefined, 'en');
    if (!t) return `No open incident is asking for ${label}.`;
    const places = `asked for at ${plural(t.places, 'place')}`;
    return t.qty ? `Still needed: ${need(asked, t.qty)}, ${places}.` : `${label[0].toUpperCase()}${label.slice(1)} is ${places}. No quantity was stated.`;
  }

  if (has(/\bpeople\b|\bpersons?\b|\btrapped\b|\bstranded\b|\bsurvivors?\b|\baffected\b/)) {
    const c = snap.counters;
    if (!c.people && !c.families) return 'No people are reported in open incidents.';
    return `${plural(c.people, 'person', 'people')}${c.families ? ` and ${plural(c.families, 'family', 'families')}` : ''} need help, across ${plural(open.length, 'open incident')}. ${c.critical} critical.`;
  }

  // Everything still needed.
  if (has(/\bneed(s|ed)?\b|\bsuppl(y|ies)\b|\brequire(d|ments?)?\b|\bshort(age)?\b|\bresources?\b/)) {
    const all = (Object.entries(snap.totals) as [Need, { qty: number; places: number }][]).sort((a, b) => b[1].places - a[1].places);
    return all.length ? `Still needed: ${list(all.map(([n, t]) => need(n, t.qty)))}.` : 'Nothing is needed right now. No open incident states a need.';
  }

  // Incidents.
  if (has(/\bresolved\b|\bfinished\b|\bcompleted\b/)) {
    const done = snap.incidents.filter((i) => i.status === 'resolved');
    return done.length
      ? `${plural(done.length, 'incident')} ${done.length === 1 ? 'has' : 'have'} been resolved: ${list(done.map(placeOf))}.`
      : 'No incidents have been resolved yet.';
  }
  if (has(/\burgent\b|\bpriority\b|\bworst\b|\bfirst\b|\bserious\b|\bnext\b/)) {
    if (!open.length) return 'There are no open incidents.';
    const top = [...open].sort((a, b) => a.priority - b.priority || a.createdAt - b.createdAt)[0];
    const assigned = snap.dispatches.some((d) => d.incidentId === top.id && d.status !== 'done');
    return `The most urgent incident is at ${placeOf(top)}: ${describe(top)}. ${assigned ? 'A unit is assigned.' : 'No unit is assigned yet.'}`;
  }
  if (has(/\bincidents?\b|\bopen\b|\brequests?\b|\breports?\b|\bsituation\b|\bstatus\b|\bsummary\b|\boverview\b|\bhappening\b/)) {
    if (!open.length) return `There are no open incidents. ${snap.counters.resolved} resolved.`;
    const by = [1, 2, 3, 4].map((p) => [p, open.filter((i) => i.priority === p).length]).filter(([, n]) => n);
    return `There ${isAre(open.length)} ${plural(open.length, 'open incident')}: ${list(by.map(([p, n]) => `${n} at priority ${p}`))}. ${snap.counters.resolved} resolved. ${free.length} of ${plural(snap.units.length, 'unit')} free.`;
  }

  return `I can answer from the live picture of this operation. ${examples}`;
}
