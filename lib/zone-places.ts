// Fills an operation with the names the map has inside its zone, after the zone is made or changed.
import { namesOnTiles, placesOnMap } from './osm';
import { addMapPlaces, withOp } from './store';
import type { Zone } from './types';

/** `settleMs`: wait, so dragging the zone about asks the map once, for where it ended up. */
export async function namesFromMap(code: string, zone: Zone, settleMs = 0) {
  if (settleMs) await new Promise((r) => setTimeout(r, settleMs));
  const key = JSON.stringify(zone);
  const still = await withOp(code, (op) => {
    if (JSON.stringify(op.zone) !== key) return false; // moved again: that change asks by itself
    op.mapPlaces = 'looking';
    return true;
  });
  if (!still?.result) return;
  const add = (found: Awaited<ReturnType<typeof placesOnMap>>) =>
    withOp(code, (op) => { if (JSON.stringify(op.zone) === key) addMapPlaces(op, found); });
  const names = await namesOnTiles(zone);
  if (names?.length) await add(names); // usable at once
  const more = await placesOnMap(zone); // gates; often slow
  if (more || !names?.length) await add(more ?? names);
}
