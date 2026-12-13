import { placesOnMap } from '@/lib/osm';
import { understand } from '@/lib/sarvam';
import { ack, addMapPlaces, broadcast, contextOf, dispatch, getOp, keepSeparate, merge, notOver, presence, removePlace, reopen, resolve, say, setPlace, setSim, setZone, snapshot } from '@/lib/store';
import { translateMissing } from '@/lib/sarvam';
import type { AckStatus, LatLng, Role, SayInput } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ code: string }> };

type Action =
  | ({ type: 'say' } & SayInput)
  | { type: 'presence'; name: string; role: Role; unitId: string | null; pos: LatLng | null }
  | { type: 'merge' | 'separate' | 'resolve' | 'reopen' | 'notOver'; incidentId: string }
  | { type: 'dispatch'; incidentId: string; unitId: string }
  | { type: 'ack'; unitId: string; status: AckStatus; by: string }
  | { type: 'broadcast'; text: string; lang: 'en' | 'hi' | 'te' }
  | { type: 'place'; name: string; at: LatLng }
  | { type: 'removePlace'; name: string }
  | { type: 'findPlaces' }
  | { type: 'sim'; running?: boolean; speed?: number; restart?: boolean }
  | { type: 'zone'; center: LatLng; radius: number; polygon?: LatLng[] };

const ACKS = ['received', 'on the way', 'reached', 'done'];
const proto = (req: Request) => req.headers.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '');
const notFound = () => Response.json({ error: 'No operation with this code' }, { status: 404 });

/** The live picture of one operation. */
export async function GET(req: Request, { params }: Ctx) {
  const op = getOp((await params).code);
  if (!op) return notFound();
  const snap = snapshot(op, req.headers.get('host'), proto(req));
  translateMissing(snap.code, snap.messages, snap.reports);
  return Response.json(snap);
}

/** Everything that changes an operation. Replies with the new picture. */
export async function POST(req: Request, { params }: Ctx) {
  const op = getOp((await params).code);
  if (!op) return notFound();
  const a = (await req.json().catch(() => null)) as Action | null;
  let ok = true;
  switch (a?.type) {
    case 'say':
      if (!a.clientId || typeof a.text !== 'string' || !a.from) ok = false;
      else {
        // how it is read is decided here, not by the phone. A message may follow up something
        // open without naming the place, which only makes sense next to the open actions.
        const u = a.kind === 'talk' && op.incidents.some((i) => i.status === 'open') ? await understand(a.text, contextOf(op)) : null;
        const follows = u?.intent === 'resolved' || u?.intent === 'update';
        say(op, { ...a, intent: follows ? u.intent : undefined, itemId: follows ? u.itemId : undefined, ...(follows ? { fields: u.fields } : {}), english: undefined });
      }
      break;
    case 'presence':
      presence(op, a);
      break;
    case 'merge':
      ok = merge(op, a.incidentId);
      break;
    case 'separate':
      ok = keepSeparate(op, a.incidentId);
      break;
    case 'resolve':
      ok = resolve(op, a.incidentId);
      break;
    case 'reopen':
      ok = reopen(op, a.incidentId);
      break;
    case 'notOver':
      ok = notOver(op, a.incidentId);
      break;
    case 'place':
      ok = setPlace(op, a.name, a.at);
      break;
    case 'removePlace':
      ok = removePlace(op, a.name);
      break;
    case 'findPlaces':
      if (op.mapPlaces === 'looking') break;
      op.mapPlaces = 'looking';
      void placesOnMap(op.zone).then((found) => addMapPlaces(op, found));
      break;
    case 'dispatch':
      ok = dispatch(op, a.incidentId, a.unitId);
      break;
    case 'ack':
      ok = ACKS.includes(a.status) && ack(op, a.unitId, a.status, a.by || 'Responder');
      break;
    case 'broadcast':
      ok = !!a.text?.trim() && broadcast(op, a.text.trim(), a.lang ?? 'en');
      break;
    case 'sim':
      ok = setSim(op, a);
      break;
    case 'zone':
      ok = setZone(op, a.center, a.radius, a.polygon);
      break;
    default:
      ok = false;
  }
  const snap = snapshot(op, req.headers.get('host'), proto(req));
  translateMissing(snap.code, snap.messages, snap.reports);
  return Response.json({ ok, snap }, { status: ok ? 200 : 400 });
}
