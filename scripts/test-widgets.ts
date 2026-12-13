// npm test — widgets hold only what was said, templates people make are checked before they are
// kept, and an inactive zone takes nothing in. Runs without AI and without a database.
import assert from 'node:assert/strict';
import { applyReadings, DEFAULTS, readByWords, start, toneOf } from '../lib/live-widgets';
import { cleanTemplate, listTemplates, removeTemplate, saveTemplate } from '../lib/my-templates';
import { SCENARIOS } from '../lib/scenarios';
import { exampleWidgets, samplesOf } from '../lib/template-samples';
import { clearAll, createOp, getOp, isInactive, listOps, say, snapshot } from '../lib/store';
import type { WidgetReading } from '../lib/types';

const read = (r: Partial<WidgetReading>): WidgetReading => ({ widget: null, title: null, kind: 'levels', unit: null, row: null, value: null, status: null, tone: 'none', ...r });
const said = (at: number) => ({ at, from: 'Radio 1', text: 'words' });

// every ready-made template watches something, and starts with no readings
for (const s of SCENARIOS) {
  const w = start(DEFAULTS[s.id]);
  assert.ok(w.length >= 2, s.id);
  assert.ok(w.every((x) => x.rows.every((r) => r.value === null && r.status === null)), s.id);
}

// a preview fills every widget, and nothing of it gets into an operation
for (const s of SCENARIOS) {
  const shown = exampleWidgets(DEFAULTS[s.id], 1e6, samplesOf(s.id));
  assert.deepEqual([shown.length, samplesOf(s.id).length], [DEFAULTS[s.id].length, DEFAULTS[s.id].length], s.id);
  shown.forEach((w, i) => assert.equal(w.rows.length, w.kind === 'trend' ? 1 : samplesOf(s.id)[i].length, `${s.id} ${w.title}`));
}
{
  const spec = { ...DEFAULTS.crowd[0], sample: samplesOf('crowd')[0] };
  assert.ok(!('sample' in start([spec])[0]) && exampleWidgets([spec], 1e6)[0].rows.length === 3);
  assert.equal(exampleWidgets([DEFAULTS.crowd[0]], 1e6)[0].rows[0].value, 80, 'without samples, its example sentence');
}

{
  const all = start(DEFAULTS.crowd);
  applyReadings(all, [read({ widget: 'W1', row: 'Gate B', value: 80, unit: '%' })], said(1));
  applyReadings(all, [read({ widget: 'W1', row: 'gate b', value: 95, unit: '%' })], said(2));
  const [gate] = all[0].rows;
  assert.deepEqual([all[0].rows.length, gate.name, gate.value, gate.past, gate.from], [1, 'Gate B', 95, [[1, 80], [2, 95]], 'Radio 1']);
  assert.equal(toneOf(all[0], gate), 'bad', 'over the limit of 90');

  // something no widget covers gets its own, and the next one like it goes in the same widget
  applyReadings(all, [read({ title: 'Diesel left', row: 'Generator 1', value: 40, unit: 'litres' })], said(3));
  applyReadings(all, [read({ title: 'diesel left', row: 'Generator 2', value: 25, unit: 'litres' })], said(4));
  assert.deepEqual([all.length, all[3].title, all[3].heard, all[3].rows.map((r) => [r.name, r.value])], [4, 'Diesel left', true, [['Generator 1', 40], ['Generator 2', 25]]]);

  // a word never goes on a scale, and an empty reading or an unknown widget changes nothing
  applyReadings(all, [read({ widget: 'W1', row: 'Gate B', status: 'Closed' }), read({ widget: 'W1', row: 'Gate B' }), read({ widget: 'W99', value: 3 })], said(5));
  assert.deepEqual([all.length, gate.value, gate.status], [4, 95, null]);

  for (let i = 0; i < 30; i++) applyReadings(all, [read({ title: `Thing ${i}`, value: i }), read({ widget: 'W1', row: `Gate ${i}`, value: i })], said(10 + i));
  assert.deepEqual([all.length, all[0].rows.length], [8, 12], 'there is a most of each');
}

// without AI, by keyword
{
  const all = start(DEFAULTS.crowd);
  const words = (t: string) => readByWords(t, all, ['Gate B', 'Main Stage']).map((r) => [r.widget, r.row, r.value, r.status]);
  assert.deepEqual(words('Gate B is 80 percent full'), [['W1', 'Gate B', 80, null]]);
  assert.deepEqual(words('Main Stage power is off'), [['W3', 'Main Stage', null, 'Stopped']]);
  for (const t of ['Is Gate B 80 percent full?', 'Send a medical team to Gate B', 'We need 4 stretchers', 'Good morning, radio check']) assert.deepEqual(words(t), [], t);
}

void (async () => {
  const zone = { name: 'North campus', center: { lat: 12.97, lng: 77.59 }, radius: 800 };
  const t = { title: ' Power level management ', brief: 'b', base: 'nothing', units: [{ name: 'Electricians', kind: 'team' }, { name: '', kind: 'team' }],
    widgets: [{ title: 'Generator load', kind: 'levels', unit: '%', limit: 90, bad: 'above', names: ['Generator 1'] }, { title: 'x', kind: 'pie' }] };
  const ok = cleanTemplate(t)!;
  assert.deepEqual([ok.title, ok.base, ok.units.length, ok.widgets.length], ['Power level management', 'industry', 1, 1]);
  assert.equal(cleanTemplate({ ...t, widgets: [] }), null);

  const kept = (await saveTemplate(t))!;
  assert.equal((await listTemplates()).length, 1);
  const code = (await createOp(kept.base, false, zone, kept))!, op = getOp(code)!;
  let s = snapshot(op, null, 'http');
  assert.equal(s.name, 'Power level management · North campus');
  assert.deepEqual([s.units.map((u) => u.name), s.widgets.map((w) => w.title), s.widgets[0].rows[0].name], [['Electricians'], ['Generator load'], 'Generator 1']);
  assert.ok(await removeTemplate(kept.id) && !(await listTemplates()).length);

  // the radio fills it, and clearing empties it but keeps what was chosen
  say(op, { clientId: 'a', from: 'Radio 1', role: 'responder', unitId: null, text: 'Generator 1 load is 96 percent', lang: 'en', gps: null, kind: 'talk' });
  assert.equal(op.widgets[0].rows[0].value, 96);
  applyReadings(op.widgets, [read({ title: 'Diesel', value: 4 })], said(1));
  clearAll(op);
  s = snapshot(op, null, 'http');
  assert.deepEqual([s.widgets.length, s.widgets[0].rows.map((r) => r.value)], [1, [null]]);

  // put to rest
  op.inactive = true;
  assert.ok(await isInactive(code) && !(await listOps()).find((o) => o.code === code)!.active);
  console.log('widgets: all checks passed');
})();
