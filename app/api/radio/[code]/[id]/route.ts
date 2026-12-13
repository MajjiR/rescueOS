import { audioOf, findTransmission, typeTranscript } from '@/lib/radio';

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

/** The officer types what was said, for a recording nothing could transcribe. */
export async function POST(req: Request, { params }: Ctx) {
  const { code, id } = await params;
  const body = (await req.json().catch(() => null)) as { text?: string } | null;
  const tx = await typeTranscript(code.toUpperCase(), id, body?.text ?? '');
  return tx ? Response.json(tx) : Response.json({ error: 'not waiting for text' }, { status: 409 });
}
