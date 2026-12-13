import { after } from 'next/server';
import { due as news, greet, tell } from '@/lib/connectors';
import { ack, addWidget, broadcast, clearAll, contextOf, dispatch, heardFrom, keepSeparate, merge, notOver, planDue, presence, removePlace, removeWidget, reopen, resolve, reviewDue, say, setBoard, setPlace, setQuietAfter, setSim, setZone, snapshot, undoClear, withOp } from '@/lib/store';
import { clearTransmissions } from '@/lib/radio';
import { plan, reviewWidgets, understand, type Understood } from '@/lib/mind';
import { openaiOn } from '@/lib/openai';
import { englishOf, translateMissing } from '@/lib/sarvam';
import type { AckStatus, LatLng, Role, SayInput, Zone } from '@/lib/types';
import { telegramReady } from '@/lib/telegram';
import { namesFromMap } from '@/lib/zone-places';

export const dynamic = 'force-dynamic';
export const maxDuration = 120; // translation and the map lookup run after the answer

type Ctx = { params: Promise<{ code: string }> };

type Action =
  | ({ type: 'say' } & SayInput)
  | { type: 'presence'; name: string; role: Role; unitId: string | null; pos: LatLng | null }
  | { type: 'merge' | 'separate' | 'resolve' | 'reopen' | 'notOver' | 'heardFrom'; incidentId: string }
  | { type: 'dispatch'; incidentId: string; unitId: string }
  | { type: 'ack'; unitId: string; status: AckStatus; by: string }
  | { type: 'broadcast'; text: string; lang: 'en' | 'hi' | 'te' }
  | { type: 'place'; name: string; at: LatLng }
  | { type: 'removePlace'; name: string }
  | { type: 'removeWidget'; id: string }
  | { type: 'findPlaces' }
  | { type: 'clearAll' | 'undoClear' }
  | { type: 'quietAfter'; seconds: number }
  | { type: 'pin' | 'active'; on: boolean }
  | { type: 'sim'; running?: boolean; speed?: number; restart?: boolean }
  | { type: 'zone'; center: LatLng; radius: number; polygon?: LatLng[] };

const ACKS = ['received', 'on the way', 'reached', 'done'];
const proto = (req: Request) => req.headers.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '');
const notFound = () => Response.json({ error: 'No operation with this code' }, { status: 404 });

/** The live picture of one operation. */
export async function GET(req: Request, { params }: Ctx) {
  // the snapshot advances any running simulation, so it is saved like a change
  const done = await withOp((await params).code, (op) => {
    const snap = snapshot(op, req.headers.get('host'), proto(req));
    return { snap, due: openaiOn() ? planDue(op) : null, review: openaiOn() ? reviewDue(op) : null, news: telegramReady() && !op.inactive ? news(op, snap) : [] };
  });
  if (!done) return notFound();
  const { snap, due, review } = done.result;
  if (due) after(async () => {
    const p = await plan(due.facts, Object.keys(due.facts.numbers));
    if (p) await withOp(snap.code, (op) => setBoard(op, { key: due.key, ...p }));
  });
  if (review) after(async () => {
    const w = await reviewWidgets(review);
    if (w) await withOp(snap.code, (op) => addWidget(op, w));
  });
  if (done.result.news.length) after(() => tell(done.op, done.result.news));
  if (snap.telegram.on) after(() => greet(snap.code));
  after(() => translateMissing(snap.code, snap.messages, snap.reports, saveEnglish));
  return Response.json(snap);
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
  const code = (await params).code;

  // How a message is read is decided here, not by the phone. It may follow up something open
  // without naming the place, which only makes sense next to the open actions. The model is
  // asked before the operation is locked, so a slow answer holds nobody up.
  let follows: Understood | null = null, read: Understood | null = null;
  if (a?.type === 'say' && a.kind === 'talk' && typeof a.text === 'string') {
    const context = (await withOp(code, contextOf))?.result;
    const u = context ? await understand(a.text, { ...context, sender: a.from }, await englishOf(a.text)) : null;
    read = u;
    if (u?.intent === 'resolved' || u?.intent === 'update') follows = u;
  }

  let lookup: Zone | null = null;
  const done = await withOp(code, (op) => {
  let ok = true;
  switch (a?.type) {
    case 'say':
      if (!a.clientId || typeof a.text !== 'string' || !a.from || op.inactive) ok = false;
      else say(op, { ...a, intent: follows?.intent, itemId: follows?.itemId, ...(follows ? { fields: follows.fields } : {}), english: undefined, readings: read?.readings,
        // only what this server's AI read counts, and a phone confirms new requests by itself
        changes: follows?.changes && { ...follows.changes, requests: [] } });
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
    case 'heardFrom':
      ok = heardFrom(op, a.incidentId);
      break;
    case 'quietAfter':
      ok = setQuietAfter(op, a.seconds);
      break;
    case 'pin':
      ok = typeof a.on === 'boolean';
      if (ok) op.pinned = a.on;
      break;
    case 'active':
      ok = typeof a.on === 'boolean';
      if (ok) op.inactive = !a.on;
      break;
    case 'place':
      ok = setPlace(op, a.name, a.at);
      break;
    case 'removePlace':
      ok = removePlace(op, a.name);
      break;
    case 'removeWidget':
      ok = removeWidget(op, a.id);
      break;
    case 'findPlaces':
      if (op.mapPlaces === 'looking') break;
      op.mapPlaces = 'looking';
      lookup = op.zone;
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
    case 'clearAll':
      ok = op.incidents.length > 0 || op.messages.length > 0; // clearing nothing would lose what can be undone
      if (ok) clearAll(op);
      break;
    case 'undoClear':
      ok = undoClear(op);
      break;
    case 'sim':
      ok = setSim(op, a);
      break;
    case 'zone':
      ok = setZone(op, a.center, a.radius, a.polygon);
      if (ok && !op.sim) lookup = op.zone; // the names inside it are different now
      break;
    default:
      ok = false;
  }
  return { ok, snap: snapshot(op, req.headers.get('host'), proto(req)) };
  });
  if (!done) return notFound();
  const { ok, snap } = done.result;
  if (ok && (a?.type === 'clearAll' || a?.type === 'undoClear')) await clearTransmissions(snap.code, a.type === 'undoClear');
  after(() => translateMissing(snap.code, snap.messages, snap.reports, saveEnglish));
  const zone = lookup as Zone | null;
  if (zone) after(() => namesFromMap(code, zone, a?.type === 'zone' ? 2500 : 0));
  return Response.json({ ok, snap }, { status: ok ? 200 : 400 });
}
