import { createOp, listOps, zoneFromPolygon } from '@/lib/store';
import type { LatLng, ScenarioId } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(await listOps());
}

/** Start a rescue operation. Returns the code responders join with. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    scenarioId?: ScenarioId;
    simulate?: boolean;
    zone?: { name: string; center?: LatLng; radius?: number; polygon?: LatLng[] }; // a zone the officer drew on the map
  } | null;
  const z = body?.zone;
  const name = String(z?.name || 'Rescue zone').slice(0, 60);
  const zone = z && Array.isArray(z.polygon)
    ? { name, center: z.polygon[0], radius: 0, polygon: z.polygon } // centre and radius are worked out from the shape
    : z && Number.isFinite(z.center?.lat) && Number.isFinite(z.center?.lng)
      ? { name, center: { lat: z.center!.lat, lng: z.center!.lng }, radius: Number(z.radius) }
      : undefined;
  if (zone?.polygon && !zoneFromPolygon(zone.polygon)) return Response.json({ error: 'a polygon needs at least 3 points' }, { status: 400 });
  const code = body?.scenarioId ? await createOp(body.scenarioId, !!body.simulate, zone) : null;
  return code ? Response.json({ code }) : Response.json({ error: 'unknown scenario' }, { status: 400 });
}
