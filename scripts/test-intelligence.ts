// Opening, following and closing work by voice.  npx tsx scripts/test-intelligence.ts
import assert from 'node:assert/strict';
import { extract, isReport } from '../lib/extract';
import { leavesDoubt, saysClosed, saysWarning } from '../lib/intent';
import { addMapPlaces, clearAll, createOp, dispatch, getOp, notOver, reopen, say, setPlace, snapshot } from '../lib/store';
import { understand } from '../lib/mind';
import { contextOf } from '../lib/store';
import { soundsLike } from '../lib/sounds-like';
import { onlyKnownNumbers, plainWords, reportFacts, spell } from '../lib/report';
import { carryOut, heardFrom, planDue, setBoard, setQuietAfter } from '../lib/store';
import { tiles } from '../lib/board';
import { tagByWords } from '../lib/tags';
import type { Changes } from '../lib/types';
import { clock, watched } from '../lib/watch';

for (const k of ['SARVAM_API_KEY', 'OPENAI_API_KEY', 'OPEN_AI_API_KEY']) delete process.env[k];

// ---------- words that close, and words that must not ----------
for (const t of ['Gate A is resolved', 'gate a all clear over', 'Ambulance no longer needed at gate 3', 'गेट ए का मामला हल हो गया है', 'Pump three is fixed'])
  assert.ok(saysClosed(t), t);
for (const t of [
  'Gate A is not resolved', 'gate A isn’t cleared', 'Is gate A resolved?', 'is gate a resolved', 'Tell me when gate A is cleared', 'Gate A will be fixed soon', 'almost done at gate A',
  'Gate B still not fixed', 'Water is finished at gate A', 'पानी खत्म हो गया', 'एक आदमी बेहोश हो गया', 'गेट ए बंद हो गया', 'నీళ్లు అయిపోయింది', 'గేట్ ఏ పరిష్కారం కాలేదు', 'the fire is under control',
]) assert.ok(!saysClosed(t), t);
assert.ok(leavesDoubt('not yet'));
assert.ok(saysWarning('Gas reading is high near pump 3') && !saysWarning('We need a doctor at gate A'));

// ---------- places every site has ----------
const place = (t: string, known?: string[]) => extract(t, known).landmark;
assert.equal(place('gate a needs a doctor'), 'Gate A');
assert.equal(place('we need a medical team at gate number three'), 'Gate 3');
assert.equal(place('गेट बी पर डॉक्टर चाहिए'), 'Gate B');
assert.equal(place('fire near the gate a man is hurt'), null);
assert.equal(place('gas leaking at pump 12'), 'Pump 12');
assert.equal(place('need water at the cafeteria', ['Cafeteria']), 'Cafeteria');
assert.equal(extract('at gate two people are hurt need ambulance').people, 2);
assert.equal(extract('gate 3 needs ambulance').people, null, 'the number of a gate is not a number of people');

// ---------- places heard nearly right ----------
const CAMPUS = ['Gate A', 'Gate B', 'Registration Desk', 'Main Stage', 'Hacking Hall', 'Food Court', 'Medical Desk', 'Parking'];
for (const [said, want] of [
  ['there is a medical emergency in foot cold. Please send medical help', 'Food Court'], ['water needed at foodcourt', 'Food Court'],
  ['send security to main state', 'Main Stage'], ['projector broken in hacking all', 'Hacking Hall'], ['crowd at the registration disk', 'Registration Desk'],
]) assert.equal(soundsLike(said, CAMPUS)?.name, want, said);
for (const said of [
  'we need food quickly', 'send a medical team', 'medical help is needed', 'the food is cold', 'main gate is crowded', 'get a doctor', 'we are packing up',
  'gate be is crowded', 'the registration is closed', 'I need a medical tent', 'the hall is full',
]) assert.equal(soundsLike(said, CAMPUS), null, said);
assert.equal(soundsLike('crowd at main hole', ['Main Hall', 'Main Hull']), null, 'two places fit equally');

// ---------- one operation ----------
const open = async () => getOp((await createOp('crowd', false, { name: 'Campus', center: { lat: 12.8386, lng: 77.6644 }, radius: 500 }))!)!;
let n = 0;
async function hear(op: Awaited<ReturnType<typeof open>>, text: string, from = 'Radio 1') {
  const u = await understand(text, contextOf(op));
  say(op, { clientId: `t${++n}`, from, role: 'responder', unitId: null, text, lang: 'en', gps: null, kind: u.isReport ? 'report' : 'talk', fields: u.fields, intent: u.intent, itemId: u.itemId });
}
const item = (op: Awaited<ReturnType<typeof open>>, name: string) => op.incidents.filter((i) => i.fields.landmark === name);

(async () => {
  {
    const op = await open();
    await hear(op, 'Gate A, one person fainted, we need a medical team');
    await hear(op, 'Gate B is overcrowded, people are pushing, send security');
    const [a] = item(op, 'Gate A'), [b] = item(op, 'Gate B');
    assert.equal(a.title, 'Medical help needed');
    assert.ok(b.warning && !a.warning);

    // nobody has said where the gates are: shown in the zone, never used as a position
    let s = snapshot(op, null, 'http');
    assert.deepEqual(s.places.map((p) => [p.name, p.source]), [['Gate A', 'heard'], ['Gate B', 'heard']]);
    assert.ok(!a.located && a.loc.lat !== b.loc.lat);

    // the officer sets one; what was reported there moves with it
    assert.ok(setPlace(op, 'gate a', { lat: 12.84, lng: 77.663 }));
    assert.deepEqual([a.located, a.loc], [true, { lat: 12.84, lng: 77.663 }]);

    // progress, doubt, then closing
    await hear(op, 'Medical team has reached gate A');
    assert.deepEqual([a.status, a.updates.at(-1)?.kind], ['open', 'update']);
    await hear(op, 'Gate A is not resolved yet');
    assert.equal(a.status, 'open');
    await hear(op, 'Gate A is resolved', 'Radio 2');
    assert.deepEqual([a.status, b.status, a.updates.at(-1)?.from], ['resolved', 'open', 'Radio 2']);
    assert.ok(reopen(op, a.id) && a.status === 'open' && !reopen(op, a.id));
  }
  {
    // two things at one gate: "resolved" alone does not say which
    const op = await open();
    await hear(op, 'Gate A needs a doctor');
    await hear(op, 'Gate A, the light is broken, send repair');
    const [doc, light] = item(op, 'Gate A');
    op.incidents.forEach((i) => (i.dupOf = null));
    await hear(op, 'Gate A is resolved');
    assert.deepEqual([doc.status, light.status, !!doc.maybe, !!light.maybe], ['open', 'open', true, true]);
    // even when the model is sure which one it was
    doc.maybe = light.maybe = null;
    say(op, { clientId: 'm1', from: 'R', role: 'responder', unitId: null, text: 'Gate A is resolved', lang: 'en', gps: null, kind: 'talk', fields: { ...extract('Gate A'), needs: ['medical'] }, intent: 'resolved', itemId: doc.id });
    assert.deepEqual([doc.status, !!doc.maybe, !!light.maybe], ['open', true, true]);
    assert.ok(notOver(op, doc.id) && !doc.maybe);
    await hear(op, 'Gate A repair is completed');
    assert.deepEqual([doc.status, light.status], ['open', 'resolved']);
  }
  {
    // closing a different place, or nothing that is open, changes nothing
    const op = await open();
    await hear(op, 'Gate A needs a doctor');
    await hear(op, 'Gate C is resolved');
    assert.deepEqual([op.incidents[0].status, op.incidents[0].maybe], ['open', null]);
    await hear(op, 'All resolved, thank you');
    assert.deepEqual([op.incidents[0].status, !!op.incidents[0].maybe], ['open', true]);
    notOver(op, op.incidents[0].id);
    // something else at the same gate is over: ask, do not close
    await hear(op, 'Gate A water is no longer needed');
    assert.deepEqual([op.incidents[0].status, !!op.incidents[0].maybe], ['open', true]);
  }
  {
    // map places: spoken names find them, the officer's and scenario's own stay put
    const op = await open();
    setPlace(op, 'Gate B', { lat: 12.838, lng: 77.665 });
    addMapPlaces(op, [{ name: 'Campus Gate A', at: { lat: 12.8395, lng: 77.6638 } }, { name: 'Gate B', at: { lat: 12.8399, lng: 77.6641 } }, { name: 'Far Away', at: { lat: 13.5, lng: 77 } }]);
    assert.deepEqual(op.places.map((p) => [p.name, p.source]), [['Gate B', 'officer'], ['Campus Gate A', 'map']]);
    await hear(op, 'Gate A needs a doctor');
    assert.deepEqual([op.incidents[0].fields.landmark, op.incidents[0].located], ['Campus Gate A', true]);
    await hear(op, 'Gate A is resolved');
    assert.equal(op.incidents[0].status, 'resolved');
    addMapPlaces(op, null);
    assert.equal(op.mapPlaces, 'failed');
    // other names lead to the same pin, and a moved zone drops names it no longer holds
    addMapPlaces(op, [{ name: 'Apollo Clinic', kind: 'clinic', aliases: ['अपोलो क्लिनिक'], at: { lat: 12.8391, lng: 77.6645 } }]);
    await hear(op, 'Apollo Clinic needs water');
    assert.deepEqual([op.incidents.at(-1)!.located, contextOf(op).placeInfo['Apollo Clinic']], [true, 'clinic; also अपोलो क्लिनिक']);
    addMapPlaces(op, [{ name: 'Lake View', at: { lat: 12.8389, lng: 77.6642 } }]);
    op.zone = { center: { lat: 12.9, lng: 77.7 }, radius: 200 };
    addMapPlaces(op, []);
    assert.deepEqual(op.places.map((x) => x.name), ['Gate B', 'Campus Gate A', 'Apollo Clinic'], 'kept: set by the officer, or something was reported there');
  }
  {
    // a misheard place is used and marked, but does not close it for somebody who was not involved
    const op = await open();
    setPlace(op, 'Food Court', { lat: 12.838, lng: 77.664 });
    await hear(op, 'Medical emergency in foot cold, send a doctor');
    const [i] = op.incidents;
    assert.deepEqual([i.fields.landmark, i.fields.heardAs, i.located], ['Food Court', 'foot cold', true]);
    await hear(op, 'foot cold is resolved', 'Radio 2');
    assert.ok(i.status === 'open' && i.maybe);
    await hear(op, 'Food Court is resolved');
    assert.equal(i.status, 'resolved');
    await hear(op, 'Room 5 needs a doctor');
    assert.equal(op.incidents.at(-1)!.fields.landmark, 'Room 5');
  }
  {
    // clearing keeps the site ready for the next test
    const op = await open();
    setPlace(op, 'Food Court', { lat: 12.838, lng: 77.664 });
    await hear(op, 'Food Court needs a doctor');
    await hear(op, 'Gate C needs water');
    dispatch(op, op.incidents[0].id, op.units[0].id);
    const last = op.incidents.at(-1)!.id;
    clearAll(op);
    const s = snapshot(op, null, 'http');
    assert.deepEqual([s.incidents.length, s.reports.length, s.messages.length, s.dispatches.length, s.counters.people], [0, 0, 0, 0, 0]);
    assert.deepEqual([op.places.map((p) => p.name), op.units[0].status], [['Food Court'], 'idle']);
    say(op, { clientId: `t${n}`, from: 'Radio 1', role: 'responder', unitId: null, text: 'Gate C needs water', lang: 'en', gps: null, kind: 'report', fields: extract('Gate C needs water') });
    assert.equal(op.incidents.length, 0, 'sending again brings nothing back');
    await hear(op, 'Food Court needs a doctor');
    const ids = op.incidents.map((i) => i.id);
    assert.ok(ids.length === 1 && ids[0] !== last);
  }
  {
    // one channel is one conversation
    const op = await open(), c1 = 'Radio (Channel 1, Radio 3)', c1b = 'Radio (Channel 1, Radio 2)', c5 = 'Radio (Channel 5, Radio 1)';
    setPlace(op, 'Food Court', { lat: 12.838, lng: 77.664 });
    await hear(op, 'So we need a medical emergency in food court. Please send help quickly. Over.', c1);
    const i = op.incidents[0];
    await hear(op, 'Food court, we need medical help please', c1b);
    assert.deepEqual([op.incidents.length, i.reportIds.length], [1, 2], 'asking again is the same task');
    await hear(op, 'Gate B needs water', c5);
    assert.equal(op.incidents.length, 2);
    await hear(op, 'Please send the help fast, over', c1);
    assert.equal(i.status, 'open', '"over" at the end closes nothing');
    await hear(op, 'The emergency is not over yet', c1);
    assert.equal(i.status, 'open');
    await hear(op, 'The emergency is over. Thank you', c1b);
    assert.deepEqual(op.incidents.map((x) => x.status), ['resolved', 'open'], 'closes what this channel asked for');
    await hear(op, 'The medical emergency in food court is over. Thank you for quick assistance.', c1);
    assert.equal(op.incidents[1].status, 'open', 'and nothing else');
  }
  {
    // another channel, or "everything", is asked about instead
    const op = await open();
    await hear(op, 'Gate A needs a doctor', 'Radio (Channel 1, Radio 1)');
    await hear(op, 'The emergency is over', 'Radio (Channel 7, Radio 4)');
    assert.ok(op.incidents[0].status === 'open' && op.incidents[0].maybe);
    op.incidents[0].maybe = null;
    await hear(op, 'Everything is resolved', 'Radio (Channel 1, Radio 1)');
    assert.ok(op.incidents[0].status === 'open' && op.incidents[0].maybe);
  }
  {
    // two requests in one message are two tasks, said once
    const op = await open();
    const f = extract('Gate A needs a doctor');
    say(op, { clientId: 'two', from: 'Radio (Channel 1)', role: 'responder', unitId: null, text: 'doctor at gate A and at gate B', lang: 'en', gps: null, kind: 'report', fields: f, changes: { requests: [{ fields: f, sameAs: null }, { fields: { ...f, landmark: 'Gate B' }, sameAs: null }], progress: [], finished: [], teams: [] } });
    assert.deepEqual([op.incidents.map((x) => x.fields.landmark), op.messages.length], [['Gate A', 'Gate B'], 1]);
  }
  {
    // the silence timer, and the report
    const op = await open(), c1 = 'Radio (Channel 1)';
    const at = (sec: number) => watched(snapshot(op, null, 'http'), op.incidents[0].createdAt + sec * 1000)[0];
    await hear(op, 'Gate A needs a doctor', c1);
    const i = op.incidents[0];
    assert.equal(at(500), undefined, 'nobody was sent, so nobody can be silent');
    dispatch(op, i.id, op.units[0].id);
    assert.deepEqual([at(60).late, at(121).late, at(121).who], [false, true, 'Medical Team']);
    assert.ok(setQuietAfter(op, 30) && !setQuietAfter(op, 1) && at(45).late);
    i.heardAt = i.createdAt + 40_000;
    assert.ok(!at(45).late && at(75).late, 'hearing from them starts it again');
    i.updates.push({ at: i.createdAt + 70_000, from: c1, text: 'reached', kind: 'update' });
    assert.ok(!at(75).late, 'so does a message about the task');
    i.updates.push({ at: i.createdAt + 200_000, from: c1, text: 'over', kind: 'resolved' });
    i.status = 'resolved';
    assert.equal(at(999), undefined);
    assert.ok(!heardFrom(op, i.id));
    const f = reportFacts(op, i.createdAt + 300_000);
    assert.deepEqual([f.actions.length, f.resolveMs, f.actions[0].longestSilenceMs, f.actions[0].sent], [1, 200_000 + i.createdAt - f.actions[0].askedAt, 130_000, ['Medical Team']]);
    assert.equal(plainWords(f).headline, 'The one action was resolved');
    assert.deepEqual([clock(62_000), clock(3_729_000), spell(200_000)], ['1:02', '1:02:09', '3 min 20 sec']);
    assert.equal(onlyKnownNumbers('It took 3 min. Then 45 people left.', 'took 3 min'), 'It took 3 min.');
  }
  {
    // what the AI reads is checked against the operation before anything changes
    const op = await open(), none = { requests: [], progress: [], finished: [], teams: [] };
    const tell = (text: string, changes: Partial<Changes>, from = 'Radio (Channel 1, Radio 1)') =>
      say(op, { clientId: `c${++n}`, from, role: 'responder', unitId: null, text, lang: 'en', gps: null, kind: 'talk', changes: { ...none, ...changes } });
    const [team] = op.units;
    await hear(op, 'Gate A needs a doctor', 'Radio (Channel 1, Radio 1)');
    const i = op.incidents[0];
    const posts = op.messages.length;
    tell(`${team.name} is on the way to gate A`, { teams: [{ unitId: team.id, item: i.id, status: 'on the way' }] });
    assert.deepEqual([op.dispatches[0].status, i.updates.length, op.messages.length], ['on the way', 1, posts + 1], 'noted, with no instruction sent');
    tell('he is fine now', { finished: [{ item: i.id, knownBy: 'guess' }] }, 'Radio (Channel 9)');
    assert.ok(i.status === 'open' && i.maybe, 'a guess asks');
    tell('it is over', { finished: [{ item: i.id, knownBy: 'place' }] }, 'Radio (Channel 9)');
    assert.equal(i.status, 'open', 'the place was not really said, by somebody who had no part in it');
    tell('it is not over yet', { finished: [{ item: i.id, knownBy: 'speaker' }] });
    assert.equal(i.status, 'open', 'doubt in the words wins');
    const f = { ...extract('Gate B needs water'), landmark: 'Gate B' };
    tell('Gate A is clear, gate B still needs water', { finished: [{ item: i.id, knownBy: 'place' }], requests: [{ fields: f, sameAs: null }] });
    assert.deepEqual([op.incidents.map((x) => x.status), op.dispatches[0].status], [['resolved', 'open'], 'done'], 'one message closes one and opens another');
    tell('please hurry with the water', { requests: [{ fields: { ...f, landmark: null }, sameAs: op.incidents[1].id }] }, 'Radio (Channel 3)');
    assert.deepEqual([op.incidents.length, op.incidents[1].reportIds.length], [2, 2]);
    // the AI says this is another one: the rule about one channel, one place must not join them
    op.incidents[1].createdAt -= 60_000;
    tell('another person at gate B needs water', { requests: [{ fields: f, sameAs: null }] }, 'Radio (Channel 3)');
    assert.deepEqual([op.incidents.length, op.incidents[2].dupOf], [3, null], 'kept apart by meaning');
    op.incidents.pop(); op.reports.pop();
    tell('something', { finished: [{ item: 'I999', knownBy: 'place' }], progress: ['nope'] });

    // the officer's orders: what is reported is what happened
    const order = { reply: '', requests: [], send: [], finish: [], reopen: [], heardFrom: [], alertAfterSec: null, tellEveryone: null, readings: [] };
    const b = op.incidents[1];
    let r = carryOut(op, 'send', { ...order, send: [{ unitId: team.id, item: b.id }, { unitId: team.id, item: b.id }], alertAfterSec: 60 });
    assert.deepEqual([r.done.length, r.failed.length, op.quietAfterSec], [2, 1, 60]);
    r = carryOut(op, 'close', { ...order, finish: [b.id, i.id], alertAfterSec: 2 });
    assert.deepEqual([r.done.length, r.failed.length, b.status], [1, 2, 'resolved']);
    r = carryOut(op, 'new', { ...order, requests: [{ fields: { ...f, landmark: 'Gate C' }, sameAs: null }] });
    assert.ok(r.done[0].startsWith('New action') && op.incidents.length === 3);

    // the plan: made once per change, and the usual numbers never disappear
    const due = planDue(op)!;
    assert.ok(due && !planDue(op));
    setBoard(op, { key: due.key, situation: 's', next: [], tiles: ['teams_free', 'made up', 'place:Gate C'] });
    const s = snapshot(op, null, 'http');
    assert.deepEqual([s.board!.fresh, tiles(s, Date.now()).map((m) => m.label).slice(0, 4)], [true, ['Open actions', 'Critical', 'Teams free', 'Open at Gate C']]);
    carryOut(op, 'close', { ...order, finish: [op.incidents[2].id] });
    assert.equal(snapshot(op, null, 'http').board!.fresh, false);
  }
  assert.deepEqual(['Mayday mayday, engine failure', 'Radio check, do you copy', 'High gas reading, methane', 'nice weather'].map(tagByWords), ['emergency', 'check', 'warning', null]);
  assert.ok(isReport('Gate B is overcrowded'));
  console.log('intelligence: all passed');
})().catch((e) => { console.error(e); process.exit(1); });
