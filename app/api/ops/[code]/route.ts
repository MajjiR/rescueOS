import { ack, broadcast, dispatch, keepSeparate, merge, presence, resolve, say, setSim, setZone, snapshot, withOp } from '@/lib/store';
import { translateMissing } from '@/lib/sarvam';
import type { AckStatus, LatLng, Role, SayInput } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ code: string }> };

type Action =
  | ({ type: 'say' } & SayInput)
  | { type: 'presence'; name: string; role: Role; unitId: string | null; pos: LatLng | null }
  | { type: 'merge' | 'separate' | 'resolve'; incidentId: string }
  | { type: 'dispatch'; incidentId: string; unitId: string }
  | { type: 'ack'; unitId: string; status: AckStatus; by: string }
  | { type: 'broadcast'; text: string; lang: 'en' | 'hi' | 'te' }
  | { type: 'sim'; running?: boolean; speed?: number; restart?: boolean }
  | { type: 'zone'; center: LatLng; radius: number; polygon?: LatLng[] };

const ACKS = ['received', 'on the way', 'reached', 'done'];
const proto = (req: Request) => req.headers.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '');
const notFound = () => Response.json({ error: 'No rescue operation with this code' }, { status: 404 });

/** The live picture of one operation. */
export async function GET(req: Request, { params }: Ctx) {
  // the snapshot advances any running simulation, so it is saved like a change
  const done = await withOp((await params).code, (op) => snapshot(op, req.headers.get('host'), proto(req)));
  if (!done) return notFound();
  translateMissing(done.result.code, done.result.messages, done.result.reports, saveEnglish);
  return Response.json(done.result);
}

/** Background translations land after the response, so they are saved separately. */
const saveEnglish = (code: string, messageId: string, reportId: string | null, english: string) =>
  withOp(code, (op) => {
    const m = op.messages.find((x) => x.id === messageId);
    if (m) m.english = english;
    const r = reportId ? op.reports.find((x) => x.id === reportId) : null;
    if (r) r.english = english;
  }).catch((e) => console.warn('[store] could not save translation:', (e as Error).message));

/** Everything that changes an operation. Replies with the new picture. */
export async function POST(req: Request, { params }: Ctx) {
  const a = (await req.json().catch(() => null)) as Action | null;
  const done = await withOp((await params).code, (op) => {
  let ok = true;
  switch (a?.type) {
    case 'say':
      if (!a.clientId || typeof a.text !== 'string' || !a.from) ok = false;
      else say(op, a);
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
  return { ok, snap: snapshot(op, req.headers.get('host'), proto(req)) };
  });
  if (!done) return notFound();
  const { ok, snap } = done.result;
  translateMissing(snap.code, snap.messages, snap.reports, saveEnglish);
  return Response.json({ ok, snap }, { status: ok ? 200 : 400 });
}
