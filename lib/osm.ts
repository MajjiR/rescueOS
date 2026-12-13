// Named gates, entrances and buildings inside a zone, from OpenStreetMap.
// The public servers are free and often busy, and many sites are not mapped in detail,
// so a zone must work without this: places are then made as people name them.
import type { LatLng, Zone } from './types';

const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const MAX = 25;

type Element = { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

/** Null when no server answered. */
export async function placesOnMap(zone: Zone): Promise<{ name: string; at: LatLng }[] | null> {
  const r = Math.min(3000, Math.round(zone.radius));
  const here = `(around:${r},${zone.center.lat.toFixed(5)},${zone.center.lng.toFixed(5)})`;
  const query = `[out:json][timeout:15];(
    node${here}["barrier"="gate"];node${here}["entrance"];
    nwr${here}["name"]["amenity"];nwr${here}["name"]["building"];nwr${here}["name"]["office"];
  );out center tags 400;`;
  for (const url of SERVERS) {
    try {
      const res = await fetch(url, {
        method: 'POST', body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(18_000),
        headers: { 'user-agent': 'zone-places/1.0' },
      });
      if (!res.ok) continue;
      return pick(((await res.json()) as { elements: Element[] }).elements);
    } catch {
      // busy or unreachable: try the next one
    }
  }
  return search(zone);
}

/** Backup: the map's search box. It knows fewer gates, but is rarely down. One request a second. */
async function search(zone: Zone): Promise<{ name: string; at: LatLng }[] | null> {
  const dLat = zone.radius / 110_540, dLng = zone.radius / (111_320 * Math.cos((zone.center.lat * Math.PI) / 180));
  const { lat, lng } = zone.center;
  const box = [lng - dLng, lat + dLat, lng + dLng, lat - dLat].map((n) => n.toFixed(5)).join(',');
  const found: Element[] = [];
  let answered = false;
  for (const q of ['gate', 'hospital', 'police', 'college']) {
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
  return answered ? pick(found) : null;
}

function pick(elements: Element[]) {
  const seen = new Set<string>();
  const found: { name: string; at: LatLng; rank: number }[] = [];
  for (const e of elements) {
    const t = e.tags ?? {};
    const at = e.center ? { lat: e.center.lat, lng: e.center.lon } : { lat: e.lat!, lng: e.lon! };
    const gate = t.barrier === 'gate' || !!t.entrance;
    const ref = t.ref && t.ref.length <= 4 ? `Gate ${t.ref.toUpperCase()}` : null;
    const name = (t['name:en'] ?? t.name ?? (gate ? ref : null))?.trim().slice(0, 40);
    if (!name || !Number.isFinite(at.lat) || !Number.isFinite(at.lng) || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    found.push({ name, at, rank: gate ? 0 : /hospital|clinic|police|fire_station/.test(t.amenity ?? '') ? 1 : 2 });
  }
  return found.sort((a, b) => a.rank - b.rank).slice(0, MAX).map(({ name, at }) => ({ name, at }));
}
