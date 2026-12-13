// The widgets of a real operation. A template only says what to watch ("Crowd at each place", in
// percent); every value comes from what people say. A level or a state that no widget covers gets
// a widget of its own, in the words that were used. Nothing in here is a made-up reading.
import type { LiveWidget, ScenarioId, WidgetKind, WidgetReading, WidgetRow, WidgetSample, WidgetSpec } from './types';

const levels = (title: string, unit: string | null, about: string, say: string, limit: number | null = null, bad: WidgetSpec['bad'] = 'above'): WidgetSpec => ({ title, kind: 'levels', unit, about, say, limit, bad, names: [] });
const board = (title: string, about: string, say: string): WidgetSpec => ({ title, kind: 'board', unit: null, about, say, limit: null, bad: 'above', names: [] });
const trend = (title: string, unit: string, about: string, say: string): WidgetSpec => ({ title, kind: 'trend', unit, about, say, limit: null, bad: 'above', names: [] });

export const DEFAULTS: Record<ScenarioId, WidgetSpec[]> = {
  crowd: [
    levels('Crowd at each place', '%', 'how full a gate, hall, stage or queue is', 'Gate B is 80 percent full', 90),
    trend('People inside', 'people', 'how many people are in the venue in total', 'We have 3200 people inside'),
    board('Stage and services', 'power, sound, lights, water, toilets and stalls: working or not', 'Main stage power is off'),
  ],
  medical: [
    levels('Beds in use', '%', 'how full a ward, the ICU or the emergency room is', 'ICU is 90 percent full', 90),
    levels('Stock', null, 'blood, oxygen and medicine that is left', 'Two units of O negative left', null, 'below'),
    board('Ambulances and rooms', 'where an ambulance is, and whether a theatre or room is free', 'Ambulance 1 is back at base'),
  ],
  police: [
    board('Wanted and missing', 'people, vehicles and objects being looked for, and whether they were found', 'The missing girl is found'),
    levels('Traffic delay', 'min', 'how long vehicles wait on a road or junction', 'Station Road has a 12 minute delay'),
    board('Roads and posts', 'roads, checkpoints and barricades: open, closed or manned', 'Market Road is closed'),
  ],
  fire: [
    levels('Temperature', '°C', 'the temperature on a floor or in a room', 'Floor 4 is at 300 degrees'),
    trend('People still inside', 'people', 'how many people are still in the building', 'Six people are still inside'),
    levels('Water and foam left', '%', 'how much water or foam an engine or tank has left', 'Engine 1 has 30 percent water left', 25, 'below'),
  ],
  aviation: [
    board('Runways', 'runways and taxiways: open, closed or being cleared', 'Runway 26 is closed'),
    board('Aircraft', 'what an aircraft is doing: airborne, holding, landed', 'Falcon 2 has landed'),
    trend('Wind', 'knots', 'the wind or crosswind at the field', 'Crosswind is 18 knots'),
  ],
  oilrig: [
    levels('Gas readings', 'ppm', 'gas such as H2S measured at a place', 'H2S is 6 ppm at the wellhead'),
    levels('Machine readings', null, 'temperature, pressure or load of a machine', 'Mud pump pressure is 290 bar'),
    board('Equipment', 'cranes, pumps and generators: running, stopped or being fixed', 'Crane 2 has stopped'),
  ],
  industry: [
    board('Production lines', 'production lines and machines: running, slow, stopped or being fixed', 'Line 3 has stopped'),
    levels('Machine readings', null, 'temperature, pressure or load of a machine', 'Boiler pressure is 9 bar'),
    levels('Stock', null, 'material, fuel or spare parts that are left', 'Forty sheets of steel left', null, 'below'),
  ],
  cyclone: [
    levels('Shelters', '%', 'how full a shelter is', 'The school shelter is 70 percent full', 90),
    board('Power, roads and phones', 'power, roads, bridges and phone network: working, cut or blocked', 'Power is out in Ward 4'),
    trend('Wind speed', 'km/h', 'the wind speed', 'Wind is 90 kilometres an hour'),
  ],
  flood: [
    levels('Water level', null, 'how high the water is at a place', 'Water is 4 feet at the bus stand'),
    levels('Shelters', '%', 'how full a shelter is', 'The school shelter is 70 percent full', 90),
    board('Roads and bridges', 'roads and bridges: open, under water or closed', 'Canal Road is under water'),
  ],
  earthquake: [
    board('Buildings', 'buildings: checked, unsafe, collapsed or being searched', 'Block C is checked and safe'),
    trend('People rescued', 'people', 'how many people have been brought out in total', '14 people are out so far'),
    board('Power, gas and roads', 'power, gas, water and roads: working, cut or blocked', 'Gas is shut off in Sector 2'),
  ],
  pandemic: [
    levels('Beds in use', '%', 'how full a ward or hospital is', 'Ward 2 is 85 percent full', 90),
    levels('Stock', null, 'masks, oxygen, medicine and test kits that are left', '200 test kits left', null, 'below'),
    board('Zones', 'areas and streets: open, sealed or being tested', 'Street 5 is sealed'),
  ],
  mining: [
    levels('Gas readings', null, 'methane, carbon monoxide or oxygen measured at a place', 'Methane is 0.8 percent at panel 3'),
    trend('People underground', 'people', 'how many people are below ground', '42 people are underground'),
    board('Machines and roof', 'machines, fans, pumps and roof supports: running, stopped or unsafe', 'Fan 2 has stopped'),
  ],
};

export const KINDS: WidgetKind[] = ['levels', 'board', 'trend'];
const MAX_WIDGETS = 8, MAX_ROWS = 12, MAX_PAST = 40;

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9 ? v : null);

const cleanSample = (s: Partial<WidgetSample> | null): WidgetSample => ({
  row: clean(s?.row, 40), value: number(s?.value), unit: clean(s?.unit, 12) || null, status: clean(s?.status, 24) || null, tone: s?.tone && ['ok', 'warn', 'bad'].includes(s.tone) ? s.tone : 'none',
});

/** A widget from outside (the AI, or the template form), or null when it is not one. */
export function cleanSpec(v: unknown): WidgetSpec | null {
  const w = v as Partial<WidgetSpec> | null, title = clean(w?.title, 40);
  if (!title || !w || !KINDS.includes(w.kind as WidgetKind)) return null;
  return {
    title, kind: w.kind!, about: clean(w.about, 160), say: clean(w.say, 120), unit: clean(w.unit, 12) || null, bad: w.bad === 'below' ? 'below' : 'above',
    limit: w.kind === 'board' ? null : number(w.limit), names: (Array.isArray(w.names) ? w.names : []).map((n) => clean(n, 40)).filter(Boolean).slice(0, MAX_ROWS),
    ...(Array.isArray(w.sample) && w.sample.length ? { sample: w.sample.slice(0, 5).map(cleanSample) } : {}),
  };
}

const blank = (name: string): WidgetRow => ({ name, value: null, unit: null, status: null, tone: 'none', at: null, from: null, text: null, past: [] });
export const start = (specs: WidgetSpec[]): LiveWidget[] => specs.slice(0, MAX_WIDGETS).map(({ sample: _, ...s }, i) => ({ ...s, id: `W${i + 1}`, rows: s.names.map(blank) }));
/** Every value goes. The widgets people chose stay; the ones the radio added go too. */
export const emptied = (all: LiveWidget[]): LiveWidget[] => all.filter((w) => !w.heard).map((w) => ({ ...w, rows: w.names.map(blank) }));

/** Past the limit is bad whatever was said; without a limit, what was said decides. */
export const toneOf = (w: LiveWidget, r: WidgetRow): WidgetRow['tone'] =>
  w.limit !== null && r.value !== null && (!r.unit || r.unit === w.unit) ? ((w.bad === 'above' ? r.value > w.limit : r.value < w.limit) ? 'bad' : 'ok') : r.tone;

/** Put what was said into the widgets. Returns what changed, in words. */
export function applyReadings(all: LiveWidget[], readings: WidgetReading[], said: { at: number; from: string; text: string }): string[] {
  const done: string[] = [];
  for (const r of readings.slice(0, 8)) {
    const value = number(r.value), status = clean(r.status, 24) || null, title = clean(r.title, 40);
    if (value === null && !status) continue;
    const fits = (w: LiveWidget) => w.kind === 'board' || value !== null; // a word cannot go on a scale
    let w = all.find((x) => x.id === r.widget && fits(x)) ?? all.find((x) => !!title && norm(x.title) === norm(title) && fits(x));
    if (!w) {
      if (!title || all.length >= MAX_WIDGETS) continue;
      const kind: WidgetKind = value === null ? 'board' : r.kind === 'trend' ? 'trend' : 'levels';
      const id = `W${Math.max(0, ...all.map((x) => Number(x.id.slice(1)) || 0)) + 1}`;
      all.push((w = { id, title, kind, unit: kind === 'board' ? null : clean(r.unit, 12) || null, about: '', say: '', limit: null, bad: 'above', names: [], rows: [], heard: true }));
    }
    const name = w.kind === 'trend' ? w.title : clean(r.row, 40) || w.title;
    let row = w.rows.find((x) => norm(x.name) === norm(name));
    if (!row) {
      if (w.rows.length >= MAX_ROWS) { // the one nobody has spoken of for longest makes room
        const oldest = w.rows.reduce((a, b) => ((b.at ?? 0) < (a.at ?? 0) ? b : a));
        w.rows.splice(w.rows.indexOf(oldest), 1);
      }
      w.rows.push((row = blank(name)));
    }
    const past: WidgetRow['past'] = value === null ? row.past : [...row.past, [said.at, value]];
    Object.assign(row, {
      value: value ?? row.value, unit: clean(r.unit, 12) || row.unit || w.unit, status, tone: r.tone,
      at: said.at, from: said.from, text: said.text.slice(0, 300), past: past.slice(-MAX_PAST),
    });
    if (w.kind === 'board' && value === null) Object.assign(row, { value: null, unit: null });
    done.push(`${row.name}: ${value !== null ? `${value}${row.unit ? ` ${row.unit}` : ''}` : status}`);
  }
  return done;
}

// ---------- without AI: by keyword ----------

const STATES: [RegExp, string, WidgetReading['tone']][] = [
  [/\b(being (fixed|repaired|cleared)|under repair)\b/i, 'Being fixed', 'warn'],
  [/\b(not working|broken|failed|is down|tripped|damaged)\b/i, 'Not working', 'bad'],
  [/\b(stopped|switched off|is off|are off|power cut|out of power)\b/i, 'Stopped', 'bad'],
  [/\b(closed|blocked|sealed)\b/i, 'Closed', 'bad'],
  [/\b(running low|is low|are low)\b/i, 'Low', 'warn'],
  [/\b(running|working|switched on|is on|back on|restored)\b/i, 'Running', 'ok'],
  [/\b(is open|reopened|open again)\b/i, 'Open', 'ok'],
];
const COMMON = new Set('each place that with this have from what where whether being into left total people many much long high full open used working running closed stopped fixed cleared'.split(' '));
const UNIT: Record<string, string> = { '%': '(?:%|percent|per cent)', '°C': '(?:°\\s*c?|degrees?)', min: 'min(?:ute)?s?\\b', 'km/h': '(?:km/?h|kmph|kilomet(?:er|re)s? (?:an|per) hour)' };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The plain reading, when the AI cannot be asked: a number in a unit a widget has, or a known word for a state. */
export function readByWords(text: string, all: LiveWidget[], places: string[]): WidgetReading[] {
  if (/\?\s*$/.test(text)) return [];
  const said = ` ${norm(text)} `;
  const named = (n: string) => !!norm(n) && said.includes(` ${norm(n)} `);
  const score = (w: LiveWidget) => [...new Set(norm(`${w.title} ${w.about}`).split(' '))].filter((k) => k.length > 3 && !COMMON.has(k) && said.includes(` ${k.replace(/s$/, '')}`)).length
    + w.rows.filter((r) => named(r.name)).length;
  const best = (list: LiveWidget[], least: number) => list.map((w) => ({ w, n: score(w) })).filter((x) => x.n >= least).sort((a, b) => b.n - a.n)[0]?.w;
  const known = [...all.flatMap((w) => w.rows.map((r) => r.name)), ...places].filter(named).sort((a, b) => b.length - a.length)[0];
  const before = /^(?:command,?\s*)?(.{2,60}?)\s+(?:is|are|has|have|at)\b/i.exec(text)?.[1].split(/[,.]\s*/).pop()?.replace(/^(the|our)\s+/i, '');
  const row = known ?? before?.split(' ').slice(-3).join(' ') ?? null;

  const value = (w: LiveWidget) => new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*${UNIT[w.unit!] ?? `${esc(w.unit!)}\\b`}`, 'i').exec(text)?.[1].replace(',', '');
  const scales = all.filter((w) => w.kind !== 'board' && w.unit && value(w));
  const w = best(scales, 1) ?? (scales.length === 1 && scales[0].unit !== 'people' ? scales[0] : undefined);
  if (w) return [{ widget: w.id, title: w.title, kind: w.kind, unit: w.unit, row, value: Number(value(w)), status: null, tone: 'none' }];

  const state = STATES.find(([re]) => re.test(text));
  const b = state && best(all.filter((x) => x.kind === 'board'), 1);
  return state && b && row ? [{ widget: b.id, title: b.title, kind: 'board', unit: null, row, value: null, status: state[1], tone: state[2] }] : [];
}
