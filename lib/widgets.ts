// The widgets of each template. HARDCODED sample readings that follow the scripted story, to
// show what that work would want on its dashboard. They are only drawn in a simulation, never
// in a real operation. Times are seconds into the script; the last value reached is shown.
import type { ScenarioId } from './types';

export type Tone = 'ok' | 'warn' | 'bad' | 'none';
type Over<T> = [t: number, value: T][];
export type Widget =
  | { kind: 'levels'; title: string; rows: { name: string; unit: string; max: number; limit: number; bad: 'above' | 'below'; at: Over<number> }[] }
  | { kind: 'board'; title: string; rows: { name: string; note: string; at: [t: number, status: string, tone: Tone][] }[] }
  | { kind: 'trend'; title: string; unit: string; max: number; limit: number; limitName: string; at: Over<number> };

export const valueAt = <T,>(at: Over<T>, t: number): T => at.reduce((v, [when, next]) => (when <= t ? next : v), at[0][1]);

export const WIDGETS: Partial<Record<ScenarioId, Widget[]>> = {
  crowd: [
    { kind: 'levels', title: 'Crowd at each gate', rows: [
      { name: 'Gate A', unit: '%', max: 120, limit: 90, bad: 'above', at: [[0, 48], [20, 55], [40, 50]] },
      { name: 'Gate B', unit: '%', max: 120, limit: 90, bad: 'above', at: [[0, 72], [8, 94], [23, 112], [52, 88], [58, 64]] },
      { name: 'Main Stage', unit: '%', max: 120, limit: 90, bad: 'above', at: [[0, 80], [14, 76], [64, 84]] },
      { name: 'Food Court', unit: '%', max: 120, limit: 90, bad: 'above', at: [[0, 61], [34, 78]] },
    ] },
    { kind: 'trend', title: 'People inside', unit: 'people', max: 6000, limit: 5000, limitName: 'Venue limit', at: [[0, 3100], [8, 3450], [17, 3900], [26, 4350], [34, 4600], [47, 4700], [58, 4650], [64, 4600]] },
    { kind: 'board', title: 'Stage and services', rows: [
      { name: 'Main stage power', note: 'Left speaker tower', at: [[0, 'Running', 'ok'], [14, 'Sparking', 'bad'], [47, 'Being fixed', 'warn'], [64, 'Running', 'ok']] },
      { name: 'Drinking water', note: 'Food court', at: [[0, 'Enough', 'ok'], [34, 'Low', 'warn'], [56, 'Refilled', 'ok']] },
      { name: 'Medical tent', note: '6 beds', at: [[0, '6 free', 'ok'], [20, '5 free', 'ok']] },
    ] },
  ],
  medical: [
    { kind: 'levels', title: 'Beds in use', rows: [
      { name: 'Emergency', unit: '%', max: 100, limit: 85, bad: 'above', at: [[0, 62], [33, 78], [52, 92], [66, 80]] },
      { name: 'ICU', unit: '%', max: 100, limit: 85, bad: 'above', at: [[0, 80], [52, 88]] },
      { name: 'Theatres', unit: '%', max: 100, limit: 85, bad: 'above', at: [[0, 25], [66, 75]] },
      { name: 'General ward', unit: '%', max: 100, limit: 85, bad: 'above', at: [[0, 71]] },
    ] },
    { kind: 'trend', title: 'ICU oxygen pressure', unit: 'bar', max: 6, limit: 3.5, limitName: 'Lowest safe', at: [[0, 4.2], [7, 4.0], [13, 3.4], [19, 3.1], [26, 2.9], [37, 3.0], [44, 3.6], [48, 4.2]] },
    { kind: 'board', title: 'Ambulances and blood', rows: [
      { name: 'Ambulance 1', note: 'Ring Road Junction', at: [[0, 'At base', 'none'], [5, 'Sent', 'warn'], [19, 'With patients', 'bad'], [52, 'Back', 'ok']] },
      { name: 'Ambulance 2', note: 'Ring Road Junction', at: [[0, 'At base', 'none'], [7, 'Sent', 'warn'], [55, 'Back', 'ok']] },
      { name: 'O negative blood', note: 'Blood bank', at: [[0, '6 units', 'ok'], [33, '2 units', 'bad'], [60, '12 units', 'ok']] },
    ] },
  ],
  police: [
    { kind: 'board', title: 'Wanted and missing', rows: [
      { name: 'Black bike, two men', note: 'Market Square', at: [[0, 'Nothing yet', 'none'], [2, 'Looking', 'bad'], [32, 'In custody', 'ok']] },
      { name: 'Girl, 6, red dress', note: 'Park Gate', at: [[0, 'Nothing yet', 'none'], [41, 'Missing', 'bad'], [60, 'Found', 'ok']] },
      { name: 'Unattended bag', note: 'Bus Stand', at: [[0, 'Nothing yet', 'none'], [19, 'Area cleared', 'bad'], [50, 'Safe', 'ok']] },
    ] },
    { kind: 'levels', title: 'Traffic delay', rows: [
      { name: 'Flyover', unit: 'min', max: 30, limit: 10, bad: 'above', at: [[0, 3], [12, 14], [24, 22], [37, 17], [66, 5]] },
      { name: 'Station Road', unit: 'min', max: 30, limit: 10, bad: 'above', at: [[0, 4], [15, 8], [32, 12], [50, 6]] },
      { name: 'Market Road', unit: 'min', max: 30, limit: 10, bad: 'above', at: [[0, 6], [5, 9], [37, 5]] },
    ] },
    { kind: 'trend', title: 'Calls to control', unit: 'in 10 min', max: 40, limit: 30, limitName: 'Needs more staff', at: [[0, 11], [5, 14], [12, 18], [19, 27], [24, 33], [32, 29], [41, 31], [50, 22], [60, 15], [66, 12]] },
  ],
  fire: [
    { kind: 'levels', title: 'Temperature by floor', rows: [
      { name: 'Floor 6', unit: '°C', max: 600, limit: 60, bad: 'above', at: [[0, 48], [13, 90], [47, 70], [64, 45]] },
      { name: 'Floor 5', unit: '°C', max: 600, limit: 60, bad: 'above', at: [[0, 110], [13, 190], [43, 140], [64, 55]] },
      { name: 'Floor 4', unit: '°C', max: 600, limit: 60, bad: 'above', at: [[0, 420], [13, 540], [36, 480], [60, 210], [64, 95], [76, 50]] },
      { name: 'Floor 3', unit: '°C', max: 600, limit: 60, bad: 'above', at: [[0, 44], [19, 58], [64, 38]] },
    ] },
    { kind: 'trend', title: 'People still inside', unit: 'people', max: 20, limit: 0, limitName: 'Everyone out', at: [[0, 15], [27, 13], [30, 9], [43, 6], [56, 3], [64, 0]] },
    { kind: 'levels', title: 'Left on the engines', rows: [
      { name: 'Engine 1 foam', unit: '%', max: 100, limit: 25, bad: 'below', at: [[0, 80], [13, 52], [30, 28], [36, 14], [60, 10]] },
      { name: 'Engine 1 water', unit: '%', max: 100, limit: 25, bad: 'below', at: [[0, 92], [19, 63], [43, 38], [64, 30]] },
      { name: 'Engine 2 water', unit: '%', max: 100, limit: 25, bad: 'below', at: [[0, 100], [60, 86], [72, 71]] },
    ] },
  ],
  aviation: [
    { kind: 'board', title: 'Runways', rows: [
      { name: 'Runway 26', note: 'Landing', at: [[0, 'Open', 'ok'], [2, 'Emergency', 'bad'], [31, 'Being cleared', 'warn'], [40, 'Open', 'ok']] },
      { name: 'Runway 08', note: 'Take-off', at: [[0, 'Open', 'ok'], [24, 'Closed, debris', 'bad'], [52, 'Open', 'ok']] },
      { name: 'Fuel depot', note: 'Bowser 3', at: [[0, 'Normal', 'ok'], [12, 'Leak', 'bad'], [35, 'Being fixed', 'warn'], [61, 'Normal', 'ok']] },
    ] },
    { kind: 'board', title: 'Aircraft', rows: [
      { name: 'Falcon 2', note: 'Crew of 2', at: [[0, 'Airborne', 'none'], [2, 'Returning', 'bad'], [31, 'Landed', 'ok']] },
      { name: 'Falcon 5', note: 'Crew of 1', at: [[0, 'Taxiing', 'none'], [24, 'Holding', 'warn'], [52, 'Took off', 'ok']] },
      { name: 'Transport 7', note: 'Crew of 4', at: [[0, 'Inbound', 'none'], [5, 'Holding', 'warn'], [44, 'Landed', 'ok']] },
    ] },
    { kind: 'trend', title: 'Crosswind', unit: 'knots', max: 30, limit: 20, limitName: 'Landing limit', at: [[0, 9], [8, 12], [15, 15], [24, 18], [35, 16], [48, 21], [56, 17], [66, 13]] },
  ],
  oilrig: [
    { kind: 'trend', title: 'H2S at the wellhead', unit: 'ppm', max: 25, limit: 10, limitName: 'Evacuate above', at: [[0, 2], [5, 6], [9, 12], [15, 15], [18, 18], [26, 16], [30, 11], [37, 6], [42, 2]] },
    { kind: 'levels', title: 'Machine readings', rows: [
      { name: 'Top drive motor', unit: '°C', max: 120, limit: 85, bad: 'above', at: [[0, 88], [2, 95], [15, 97], [30, 84], [47, 68]] },
      { name: 'Mud pump pressure', unit: 'bar', max: 400, limit: 345, bad: 'above', at: [[0, 290], [18, 315], [42, 296]] },
      { name: 'Generator load', unit: '%', max: 120, limit: 90, bad: 'above', at: [[0, 58], [34, 104], [64, 60]] },
    ] },
    { kind: 'board', title: 'Equipment', rows: [
      { name: 'Crane 2', note: 'Crane Deck', at: [[0, 'Running', 'ok'], [23, 'Stopped', 'bad'], [26, 'Being fixed', 'warn'], [52, 'Running', 'ok']] },
      { name: 'Generator 2', note: 'Engine Room', at: [[0, 'Running', 'ok'], [34, 'Tripped', 'bad'], [58, 'Being fixed', 'warn'], [64, 'Running', 'ok']] },
      { name: 'Blowout preventer', note: 'Tested today', at: [[0, 'Ready', 'ok']] },
    ] },
  ],
  industry: [
    { kind: 'board', title: 'Production lines', rows: [
      { name: 'Line 1', note: '118 an hour', at: [[0, 'Running', 'ok']] },
      { name: 'Line 2', note: '104 an hour', at: [[0, 'Running', 'ok'], [22, 'Slow', 'warn'], [57, 'Running', 'ok']] },
      { name: 'Line 3', note: 'Conveyor belt', at: [[0, 'Running', 'ok'], [2, 'Stopped', 'bad'], [18, 'Being fixed', 'warn'], [44, 'Running', 'ok']] },
    ] },
    { kind: 'trend', title: 'Boiler pressure', unit: 'bar', max: 14, limit: 10, limitName: 'Limit', at: [[0, 8.2], [5, 9.6], [9, 11], [18, 11.8], [25, 11.4], [31, 9.8], [35, 8]] },
    { kind: 'levels', title: 'Safety readings', rows: [
      { name: 'Paint shop fumes', unit: 'ppm', max: 400, limit: 200, bad: 'above', at: [[0, 70], [14, 160], [22, 310], [40, 220], [57, 60]] },
      { name: 'Floor noise', unit: 'dB', max: 120, limit: 90, bad: 'above', at: [[0, 82], [2, 74], [44, 83]] },
      { name: 'Compressor heat', unit: '°C', max: 120, limit: 95, bad: 'above', at: [[0, 71], [31, 78], [57, 73]] },
    ] },
  ],
};
