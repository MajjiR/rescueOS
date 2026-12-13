import { after } from 'next/server';
import { audioServiceUp, listTransmissions, runTransmission, receive } from '@/lib/radio';
import { sarvamOn } from '@/lib/sarvam';
import type { Lang } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 120; // cleaning + transcription run after the 202

type Ctx = { params: Promise<{ code: string }> };
const MAX = 16_000_000;

/** What the radio gateway has sent to this operation, newest first. */
export async function GET(_req: Request, { params }: Ctx) {
  const code = (await params).code.toUpperCase();
  return Response.json({
    transmissions: await listTransmissions(code),
    audioService: await audioServiceUp(),
    transcription: sarvamOn() ? 'sarvam' : 'none',
  });
}

/** A recording from the walkie-talkie gateway. Send the audio as the request body
 *  (any audio content type) or as a multipart field named "file". Header
 *  `x-source` names the radio, for example "Team Two". Answers 202 at once. */
export async function POST(req: Request, { params }: Ctx) {
  const code = (await params).code.toUpperCase();
  const type = req.headers.get('content-type') ?? '';
  let buf: Buffer;
  let mime = type.split(';')[0].trim() || 'application/octet-stream';
  let source = req.headers.get('x-source')?.trim().slice(0, 40) || 'Walkie-talkie';
  let lang: Lang | null = null;
  if (type.startsWith('multipart/form-data')) {
    const form = await req.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof Blob)) return Response.json({ error: 'no audio file' }, { status: 400 });
    buf = Buffer.from(await file.arrayBuffer());
    mime = file.type || mime;
    source = String(form?.get('source') ?? source).slice(0, 40);
    const l = form?.get('lang');
    lang = l === 'en' || l === 'hi' || l === 'te' ? l : null;
  } else {
    buf = Buffer.from(await req.arrayBuffer());
    const l = req.headers.get('x-lang');
    lang = l === 'en' || l === 'hi' || l === 'te' ? l : null;
  }
  if (buf.length === 0) return Response.json({ error: 'empty audio' }, { status: 400 });
  if (buf.length > MAX) return Response.json({ error: 'audio too large' }, { status: 413 });
  const tx = await receive(code, buf, mime, source, lang);
  if (!tx) return Response.json({ error: 'No rescue operation with this code' }, { status: 404 });
  after(() => runTransmission(tx));
  return Response.json(tx, { status: 202 });
}
