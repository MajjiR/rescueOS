// Everything with a name inside a zone, from OpenStreetMap: gates, buildings, shops, roads, parks.
// The public servers are free and often busy, and many sites are not mapped in detail,
// so a zone must work without this: places are then made as people name them.
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import type { LatLng, Zone } from './types';

const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const MAX = 120;

/** A place on the map: what it is ("hospital", "road") and its names in other languages. */
export type MapPlace = { name: string; at: LatLng; kind?: string; aliases?: string[] };

type Element = { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

const TILES = 'https://tiles.openfreemap.org/planet';
const ZOOM = 14; // the closest the tiles go; they hold every shop, stop and road name

/** The names drawn on the map itself. Quick and rarely down, but it has few gates. Null when it did not answer. */
export async function namesOnTiles(zone: Zone): Promise<MapPlace[] | null> {
  try {
    const get = (url: string) => fetch(url, { headers: { 'user-agent': 'zone-places/1.0' }, signal: AbortSignal.timeout(8000) });
    const about = await get(TILES);
    const url = about.ok && ((await about.json()) as { tiles?: string[] }).tiles?.[0];
    if (!url) return null;
    const n = 2 ** ZOOM, { lat, lng } = zone.center, r = Math.min(3000, zone.radius);
    const col = (x: number) => Math.floor(((x + 180) / 360) * n);
    const row = (y: number) => Math.floor(((1 - Math.asinh(Math.tan((y * Math.PI) / 180)) / Math.PI) / 2) * n);
    const dLat = r / 110_540, dLng = r / (111_320 * Math.cos((lat * Math.PI) / 180));
    const wanted: [number, number][] = [];
    for (let x = col(lng - dLng); x <= col(lng + dLng); x++) for (let y = row(lat + dLat); y <= row(lat - dLat); y++) wanted.push([x, y]);
    const parts = await Promise.all(wanted.slice(0, 25).map(async ([x, y]) => {
      const res = await get(url.replace('{z}', `${ZOOM}`).replace('{x}', `${x}`).replace('{y}', `${y}`));
      if (!res.ok) return null;
      const tile = new VectorTile(new PbfReader(new Uint8Array(await res.arrayBuffer())));
      const found: Element[] = [];
      for (const id of ['poi', 'transportation_name', 'place', 'park', 'water_name', 'aerodrome_label']) {
        const layer = tile.layers[id];
        for (let i = 0; layer && i < layer.length; i++) {
          const f = layer.feature(i), shape = f.toGeoJSON(x, y, ZOOM).geometry;
          const line = shape.type === 'Point' ? [shape.coordinates] : shape.type === 'LineString' ? shape.coordinates
            : shape.type === 'MultiLineString' || shape.type === 'Polygon' ? shape.coordinates[0] : null;
          if (!line?.length) continue;
          // a road crosses the whole tile: the point of it nearest the middle of the zone
          const [lon, la] = line.reduce((a, b) => (Math.hypot(b[0] - lng, b[1] - lat) < Math.hypot(a[0] - lng, a[1] - lat) ? b : a));
          const tags = Object.fromEntries(Object.entries(f.properties).map(([k, v]) => [k, String(v)]));
          if (id === 'place' && /^(city|town|state|province|country|continent)$/.test(tags.class)) continue; // holds the zone, not in it
          if (tags.class === 'place_of_worship') tags.subclass = '';
          if (id === 'transportation_name') Object.assign(tags, { highway: 'road', ref: '' });
          else tags.amenity = id === 'poi' ? tags.subclass || tags.class || 'place' : id === 'park' ? 'park' : id === 'water_name' ? 'water' : id === 'place' ? tags.class || 'area' : 'airport';
          found.push({ lat: la, lon, tags });
        }
      }
      return found;
    }));
    const answered = parts.filter((p) => p !== null);
    return answered.length ? pick(answered.flat(), zone) : null;
  } catch {
    return null;
  }
}

/** Gates and entrances too, from the query servers. Null when no server answered. */
export async function placesOnMap(zone: Zone): Promise<MapPlace[] | null> {
  const r = Math.min(3000, Math.round(zone.radius));
  const here = `(around:${r},${zone.center.lat.toFixed(5)},${zone.center.lng.toFixed(5)})`;
  const query = `[out:json][timeout:15];(
    node${here}["barrier"="gate"];node${here}["entrance"];
    nwr${here}["name"][~"^(amenity|building|office|shop|tourism|leisure|healthcare|aeroway|man_made|historic|railway|public_transport|place|landuse)$"~"."];
    way${here}["name"]["highway"];
  );out center tags 800;`;
  for (const url of SERVERS) {
    try {
      const res = await fetch(url, {
        method: 'POST', body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(18_000),
        headers: { 'user-agent': 'zone-places/1.0' },
      });
      if (!res.ok) continue;
      return pick(((await res.json()) as { elements: Element[] }).elements, zone);
    } catch {
      // busy or unreachable: try the next one
    }
  }
  return search(zone);
}

/** Backup: the map's search box. It knows fewer gates, but is rarely down. One request a second. */
async function search(zone: Zone): Promise<MapPlace[] | null> {
  const dLat = zone.radius / 110_540, dLng = zone.radius / (111_320 * Math.cos((zone.center.lat * Math.PI) / 180));
  const { lat, lng } = zone.center;
  const box = [lng - dLng, lat + dLat, lng + dLng, lat - dLat].map((n) => n.toFixed(5)).join(',');
  const found: Element[] = [];
  let answered = false;
  for (const q of ['gate', 'hospital', 'police', 'college', 'restaurant', 'bus stop', 'park', 'hotel']) {
    if (answered) await new Promise((r) => setTimeout(r, 1100));
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${q}&format=jsonv2&bounded=1&limit=10&viewbox=${box}`, {
        headers: { 'user-agent': 'zone-places/1.0' }, signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      answered = true;
      for (const e of (await res.json()) as { name?: string; lat: string; lon: string; type: string }[])
        found.push({ lat: Number(e.lat), lon: Number(e.lon), tags: { name: e.name ?? '', amenity: e.type, ...(q === 'gate' ? { barrier: 'gate' } : {}) } });
    } catch {
      // carry on with what there is
    }
  }
  return answered ? pick(found, zone) : null;
}

/** What a place is, in a word: "hospital", "bus stop", "road". */
const kindOf = (t: Record<string, string>) => {
  const k = [t.amenity, t.healthcare, t.shop && (t.shop === 'yes' ? 'shop' : `${t.shop} shop`), t.tourism, t.leisure, t.aeroway, t.railway, t.public_transport && 'stop', t.highway && 'road',
    t.man_made, t.historic, t.office && (t.office === 'yes' ? 'office' : `${t.office} office`), t.landuse, t.building && (t.building === 'yes' ? 'building' : t.building), t.place].find((v) => v && v !== 'yes');
  return k?.replace(/_/g, ' ').slice(0, 30);
};

/** The places worth knowing: gates first, then help, then the rest, nearest the centre first. */
function pick(elements: Element[], { center: centre, radius }: Zone): MapPlace[] {
  const seen = new Set<string>();
  const found: (MapPlace & { rank: number; far: number })[] = [];
  for (const e of elements) {
    const t = e.tags ?? {};
    const at = e.center ? { lat: e.center.lat, lng: e.center.lon } : { lat: e.lat!, lng: e.lon! };
    const gate = t.barrier === 'gate' || !!t.entrance;
    const ref = t.ref && t.ref.length <= 4 ? `Gate ${t.ref.toUpperCase()}` : null;
    const name = (t['name:en'] ?? t.name ?? (gate ? ref : null))?.trim().slice(0, 40);
    if (!name || !Number.isFinite(at.lat) || !Number.isFinite(at.lng) || seen.has(name.toLowerCase())) continue;
    const far = Math.hypot((at.lat - centre.lat) * 110_540, (at.lng - centre.lng) * 111_320 * Math.cos((centre.lat * Math.PI) / 180));
    if (far > radius) continue;
    seen.add(name.toLowerCase());
    const other = [t.name, t['name:hi'], t['name:te'], t['name:kn'], t['name:mr'], t.alt_name, t.short_name, t.official_name].flatMap((n) => n?.split(';') ?? [])
      .map((n) => n.trim().slice(0, 60)).filter((n) => n && n.toLowerCase() !== name.toLowerCase());
    found.push({
      name, at, kind: gate ? 'gate' : kindOf(t), aliases: [...new Set(other)].slice(0, 5), far,
      rank: gate ? 0 : /hospital|clinic|doctors|police|fire_station|pharmacy/.test(t.amenity ?? '') ? 1 : t.highway ? 3 : 2,
    });
  }
  return found.sort((a, b) => a.rank - b.rank || a.far - b.far).slice(0, MAX).map(({ name, at, kind, aliases }) => ({ name, at, kind, aliases }));
}
