// What a template looks like in use, for its preview only. These rows are INVENTED. They never
// reach an operation: a real one starts empty (lib/live-widgets.ts).
import { DEFAULTS, applyReadings, readByWords, start } from './live-widgets';
import type { LiveWidget, ScenarioId, WidgetSample, WidgetSpec } from './types';

type Row = [row: string, value: number | string, tone?: WidgetSample['tone'], unit?: string];

/** In the order of the widgets in DEFAULTS. The rows of a trend are one value after another. */
const ROWS: Record<ScenarioId, Row[][]> = {
  general: [],
  crowd: [
    [['Gate A', 55], ['Gate B', 96], ['Food Court', 78]], [['', 3100], ['', 3450], ['', 3900], ['', 4600]],
    [['Main stage power', 'Off', 'bad'], ['Drinking water', 'Low', 'warn'], ['Sound', 'Working', 'ok']],
  ],
  medical: [
    [['ICU', 92], ['Emergency', 78], ['General ward', 71]], [['O negative blood', 2, 'bad', 'units'], ['Oxygen', 14, 'ok', 'cylinders']],
    [['Ambulance 1', 'With patient', 'warn'], ['Ambulance 2', 'At base', 'ok'], ['Theatre 2', 'Free', 'ok']],
  ],
  police: [
    [['Girl, red dress', 'Missing', 'bad'], ['Black bike', 'Found', 'ok']], [['Station Road', 12, 'warn'], ['Flyover', 22, 'bad'], ['Market Road', 5, 'ok']],
    [['Market Road', 'Closed', 'bad'], ['Checkpoint 2', 'Manned', 'ok']],
  ],
  fire: [
    [['Floor 4', 300, 'bad'], ['Floor 5', 140, 'warn'], ['Floor 3', 44, 'ok']], [['', 15], ['', 13], ['', 9], ['', 6]],
    [['Engine 1 water', 18], ['Engine 2 water', 86], ['Engine 1 foam', 40]],
  ],
  aviation: [
    [['Runway 26', 'Closed', 'bad'], ['Runway 08', 'Open', 'ok']], [['Falcon 2', 'Landed', 'ok'], ['Transport 7', 'Holding', 'warn']], [['', 9], ['', 12], ['', 18], ['', 16]],
  ],
  oilrig: [
    [['Wellhead', 6, 'warn'], ['Mud room', 1, 'ok']], [['Mud pump', 290, 'ok', 'bar'], ['Top drive motor', 95, 'bad', '°C']],
    [['Crane 2', 'Stopped', 'bad'], ['Generator 2', 'Being fixed', 'warn'], ['Crane 1', 'Running', 'ok']],
  ],
  industry: [
    [['Line 3', 'Stopped', 'bad'], ['Line 2', 'Slow', 'warn'], ['Line 1', 'Running', 'ok']], [['Boiler', 9, 'ok', 'bar'], ['Compressor', 98, 'bad', '°C']], [['Steel sheets', 40, 'warn', 'sheets'], ['Diesel', 800, 'ok', 'litres']],
  ],
  cyclone: [
    [['School shelter', 94], ['Town hall', 62]], [['Power, Ward 4', 'Out', 'bad'], ['Coast road', 'Blocked', 'bad'], ['Phones', 'Working', 'ok']], [['', 60], ['', 75], ['', 90], ['', 110]],
  ],
  flood: [
    [['Bus stand', 4, 'bad', 'feet'], ['Canal Road', 2, 'warn', 'feet']], [['School shelter', 72], ['Temple hall', 93]], [['Canal Road', 'Under water', 'bad'], ['Old bridge', 'Open', 'ok']],
  ],
  earthquake: [
    [['Block C', 'Safe', 'ok'], ['Block A', 'Unsafe', 'bad'], ['Block B', 'Being searched', 'warn']], [['', 3], ['', 8], ['', 11], ['', 14]], [['Gas, Sector 2', 'Shut off', 'warn'], ['Main road', 'Open', 'ok']],
  ],
  pandemic: [
    [['Ward 2', 94], ['Ward 1', 65]], [['Test kits', 200, 'ok', 'kits'], ['Masks', 50, 'bad', 'boxes']], [['Street 5', 'Sealed', 'bad'], ['Street 8', 'Being tested', 'warn']],
  ],
  mining: [
    [['Panel 3', 0.8, 'warn', '%'], ['Main shaft', 0.1, 'ok', '%']], [['', 60], ['', 54], ['', 42]], [['Fan 2', 'Stopped', 'bad'], ['Pump 1', 'Running', 'ok']],
  ],
};

export const samplesOf = (id: ScenarioId): WidgetSample[][] => ROWS[id].map((rows) => rows.map(([row, v, tone = 'none', unit]) => ({
  row, value: typeof v === 'number' ? v : null, status: typeof v === 'string' ? v : null, unit: unit ?? null, tone,
})));

/** The general dashboard starts without widgets, so its preview shows some that could be added. */
export const previewOf = (id: ScenarioId): { widgets: WidgetSpec[]; samples: WidgetSample[][]; grows: boolean } =>
  id === 'general' ? { widgets: [DEFAULTS.crowd[0], DEFAULTS.crowd[2]], samples: [samplesOf('crowd')[0], samplesOf('crowd')[2]], grows: true } : { widgets: DEFAULTS[id], samples: samplesOf(id), grows: false };

/** The widgets with example rows in them. One with no examples shows what its example sentence would fill. */
export function exampleWidgets(specs: WidgetSpec[], now: number, samples: (WidgetSample[] | undefined)[] = specs.map((s) => s.sample)): LiveWidget[] {
  return specs.map((s, k) => {
    const [w] = start([s]), all = [w];
    w.id = `P${k}`;
    const rows = samples[k]?.length ? samples[k]! : readByWords(s.say, all, []);
    rows.forEach((r, i) => applyReadings(all, [{ ...r, widget: w.id, title: null, kind: s.kind }], { at: now - (rows.length - i) * 45_000, from: `Radio ${(i % 3) + 1}`, text: s.say }));
    return w;
  });
}
