// npm test — a typed sentence read without AI, and a map outline turned into corners of a zone.
import { KNOWN_PLACES } from '../lib/known-places';
import { outlineOf, rank, readArea } from '../lib/place-search';
import { zoneFromPolygon } from '../lib/store';

let failed = 0;
const eq = (label: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) return;
  failed++;
  console.log(`FAIL ${label}\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`);
};
const read = (t: string) => { const r = readArea(t); return [r.searches[0] ?? null, r.scenarioId, r.radius]; };

eq('full sentence', read('Crowd control at Cubbon Park, Bengaluru, 1 km around'), ['Cubbon Park, Bengaluru', 'crowd', 1000]);
eq('only a place', read('IIT Madras'), ['IIT Madras', null, null]);
eq('a name with "of" in it', read('Scaler School of Technology'), ['Scaler School of Technology', null, null]);
eq('metres', read('fire near Hitech City within 500 m'), ['Hitech City', 'fire', 500]);
eq('too big is held to the limit', readArea('flood in Assam 900 km').radius, 15000);
eq('nothing', read('  '), [null, null, null]);

const ring = (n: number, r: number) => [...Array(n + 1).keys()].map((i) => [77.59 + r * Math.cos((2 * Math.PI * (i % n)) / n), 12.97 + r * Math.sin((2 * Math.PI * (i % n)) / n)]);
eq('a square keeps its 4 corners', outlineOf({ type: 'Polygon', coordinates: [ring(4, 0.01)] })?.length, 4);
const big = outlineOf({ type: 'Polygon', coordinates: [ring(900, 0.02)] });
eq('many corners become few', !!big && big.length >= 8 && big.length <= 60, true);
eq('the store accepts it', !!zoneFromPolygon(big), true);
eq('the biggest part is used', outlineOf({ type: 'MultiPolygon', coordinates: [[ring(3, 0.001)], [ring(6, 0.01)]] })?.length, 6);
eq('a whole state is no zone', outlineOf({ type: 'Polygon', coordinates: [ring(12, 2)] }), null);
eq('a point has no outline', outlineOf({ type: 'Point', coordinates: [77, 12] }), null);

const near = (name: string, key = 'landuse', lng = 77) => ({ properties: { name, osm_type: 'W', osm_id: 1, osm_key: key, osm_value: 'commercial' }, geometry: { coordinates: [lng, 12] as [number, number] } });
eq('close matches: same first word before the same kind of place', rank('Wipro Tech Park, Bengaluru', [near('AMR Tech Park'), near('Wipro SEZ'), near('Wipro Park'), near('Wipro Park'), near('Wipro Park', 'highway', 78)]).map((f) => f.properties.name), ['Wipro Park', 'Wipro SEZ', 'AMR Tech Park']);

for (const p of KNOWN_PLACES) {
  const zone = p.outline && zoneFromPolygon(p.outline);
  eq(`${p.name} is a usable zone near Bengaluru`, [p.outline === null || !!zone, Math.abs(p.center.lat - 12.97) < 0.5, Math.abs(p.center.lng - 77.6) < 0.3, !zone || zone.radius <= 25_000], [true, true, true, true]);
}

console.log(failed ? `${failed} place check(s) failed` : 'place: all checks passed');
process.exit(failed ? 1 : 0);
