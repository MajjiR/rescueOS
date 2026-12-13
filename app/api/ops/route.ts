import { after } from 'next/server';
import { listTemplates } from '@/lib/my-templates';
import { createOp, listOps, withOp, zoneFromPolygon } from '@/lib/store';
import type { LatLng, ScenarioId } from '@/lib/types';
import { namesFromMap } from '@/lib/zone-places';

export const dynamic = 'force-dynamic';
export const maxDuration = 120; // looking up places runs after the answer

export async function GET() {
  return Response.json(await listOps());
}

/** Start an operation. Returns the code responders join with. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    scenarioId?: ScenarioId;
    simulate?: boolean;
    templateId?: string; // one people made themselves; it needs a zone
    zone?: { name: string; center?: LatLng; radius?: number; polygon?: LatLng[] }; // a zone the officer drew on the map
  } | null;
  const z = body?.zone;
  const name = String(z?.name || 'Zone').slice(0, 60);
  const zone = z && Array.isArray(z.polygon)
    ? { name, center: z.polygon[0], radius: 0, polygon: z.polygon } // centre and radius are worked out from the shape
    : z && Number.isFinite(z.center?.lat) && Number.isFinite(z.center?.lng)
      ? { name, center: { lat: z.center!.lat, lng: z.center!.lng }, radius: Number(z.radius) }
      : undefined;
  if (zone?.polygon && !zoneFromPolygon(zone.polygon)) return Response.json({ error: 'a polygon needs at least 3 points' }, { status: 400 });
  const mine = body?.templateId ? (await listTemplates()).find((t) => t.id === body.templateId) : undefined;
  if (body?.templateId && (!mine || !zone)) return Response.json({ error: 'this template is gone, or no zone was given' }, { status: 400 });
  const code = mine ? await createOp(mine.base, false, zone, mine) : body?.scenarioId ? await createOp(body.scenarioId, !!body.simulate, zone) : null;
  // gates and buildings on the map, found in the background; people's own names work without them
  const op = code && zone ? await withOp(code, (o) => { o.mapPlaces = 'looking'; return o.zone; }) : null;
  if (code && op) after(() => namesFromMap(code, op.result));
  return code ? Response.json({ code }) : Response.json({ error: 'unknown scenario' }, { status: 400 });
}
