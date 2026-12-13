import { audioOf, findTransmission, settle, typeTranscript } from '@/lib/radio';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Ctx = { params: Promise<{ code: string; id: string }> };

/** The recording itself. ?variant=raw (as received) or clean (after the audio service). */
export async function GET(req: Request, { params }: Ctx) {
  const { code, id } = await params;
  const tx = await findTransmission(code.toUpperCase(), id);
  const a = tx && (await audioOf(id));
  if (!tx || !a) return Response.json({ error: 'not found' }, { status: 404 });
  const clean = new URL(req.url).searchParams.get('variant') === 'clean';
  const body = clean ? a.clean : a.raw;
  if (!body) return Response.json({ error: 'no cleaned audio for this recording' }, { status: 404 });
  return new Response(new Uint8Array(body), { headers: { 'content-type': clean ? 'audio/wav' : a.rawType, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}

/** The officer types what was said, for a recording nothing could transcribe or that was not
 *  clear enough to act on. `ignore` leaves an unclear one as it is. */
export async function POST(req: Request, { params }: Ctx) {
  const { code, id } = await params;
  const body = (await req.json().catch(() => null)) as { text?: unknown; ignore?: boolean } | null;
  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 1500) : '';
  const tx = (text && (await typeTranscript(code.toUpperCase(), id, text))) || (text || body?.ignore ? await settle(code.toUpperCase(), id, text || null) : null);
  return tx ? Response.json(tx) : Response.json({ error: 'not waiting for text' }, { status: 409 });
}
