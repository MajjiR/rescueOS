import { createOp, listOps } from '@/lib/store';
import type { LatLng, ScenarioId } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(listOps());
}

/** Start a rescue operation. Returns the code responders join with. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    scenarioId?: ScenarioId;
    simulate?: boolean;
    zone?: { name: string; center: LatLng; radius: number }; // a zone the officer drew on the map
  } | null;
  const z = body?.zone;
  const zone = z && Number.isFinite(z.center?.lat) && Number.isFinite(z.center?.lng)
    ? { name: String(z.name || 'Rescue zone').slice(0, 60), center: { lat: z.center.lat, lng: z.center.lng }, radius: Number(z.radius) }
    : undefined;
  const code = body?.scenarioId ? createOp(body.scenarioId, !!body.simulate, zone) : null;
  return code ? Response.json({ code }) : Response.json({ error: 'unknown scenario' }, { status: 400 });
}
