import { after } from 'next/server';
import { audioServiceUp, isAudio, listenerOf, listTransmissions, receive, runTransmission, setListener, type Heard } from '@/lib/radio';
import { hasOp, isInactive } from '@/lib/store';
import { sarvamOn } from '@/lib/sarvam';
import type { Lang } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 120; // cleaning + transcription run after the 202

type Ctx = { params: Promise<{ code: string }> };
const MAX = 16_000_000;

/** What the radio gateway has sent to this operation, newest first. */
export async function GET(_req: Request, { params }: Ctx) {
  const code = (await params).code.toUpperCase();
  if (!(await hasOp(code))) return Response.json({ error: 'No rescue operation with this code' }, { status: 404 });
  return Response.json({
    transmissions: await listTransmissions(code),
    listener: await listenerOf(code),
    audioService: await audioServiceUp(),
    transcription: sarvamOn() ? 'sarvam' : 'none',
  });
}

/** A recording from the walkie-talkie gateway. Send the audio as the request body
 *  (any audio content type) or as a multipart field named "file". Header
 *  `x-source` names the radio, for example "Team Two". Answers 202 at once.
 *  The radio listener in edge/ has the words already: it adds the fields "text",
 *  "textLang" and "id", and sending the same id again is safe. */
export async function POST(req: Request, { params }: Ctx) {
  const code = (await params).code.toUpperCase();
  // 400 tells the listener not to keep the message and send it when the zone is active again
  if (await isInactive(code)) return Response.json({ error: 'This zone is inactive' }, { status: 400 });
  const type = req.headers.get('content-type') ?? '';
  let buf: Buffer;
  let mime = type.split(';')[0].trim() || 'application/octet-stream';
  let source = req.headers.get('x-source')?.trim().slice(0, 40) || 'Walkie-talkie';
  let lang: Lang | null = null;
  let heard: Heard | undefined;
  if (type.startsWith('multipart/form-data')) {
    const form = await req.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof Blob)) return Response.json({ error: 'no audio file' }, { status: 400 });
    buf = Buffer.from(await file.arrayBuffer());
    mime = file.type || mime;
    source = String(form?.get('source') ?? source).slice(0, 40);
    const l = form?.get('lang');
    lang = l === 'en' || l === 'hi' || l === 'te' ? l : null;
    const text = String(form?.get('text') ?? '').trim().slice(0, 1500);
    const id = String(form?.get('id') ?? '').slice(0, 200);
    if (text && id) heard = { id, text, lang: String(form?.get('textLang') ?? '') };
  } else {
    buf = Buffer.from(await req.arrayBuffer());
    const l = req.headers.get('x-lang');
    lang = l === 'en' || l === 'hi' || l === 'te' ? l : null;
  }
  if (buf.length === 0) return Response.json({ error: 'empty audio' }, { status: 400 });
  if (buf.length > MAX) return Response.json({ error: 'audio too large' }, { status: 413 });
  if (!isAudio(mime)) return Response.json({ error: 'not an audio recording' }, { status: 415 });
  const tx = await receive(code, buf, mime, source, lang, heard);
  if (!tx) return Response.json({ error: 'No rescue operation with this code' }, { status: 404 });
  // after() keeps the stages running on Vercel once the 202 is sent; outside a
  // request (the tests call this handler directly) just run them in the background
  try { after(() => runTransmission(tx)); } catch { void runTransmission(tx); }
  return Response.json(tx, { status: 202 });
}

/** The radio listener says which channels it hears and who is talking, every second or so. */
export async function PUT(req: Request, { params }: Ctx) {
  const ok = await setListener((await params).code.toUpperCase(), await req.json().catch(() => null));
  return ok ? Response.json({ ok }) : Response.json({ error: 'No rescue operation with this code' }, { status: 404 });
}
