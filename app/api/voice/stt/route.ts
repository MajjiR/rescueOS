import { sarvamOn, speechToText } from '@/lib/sarvam';
import type { Lang } from '@/lib/types';

/** Recorded speech in, text out. 501 when no key is set: the phone then uses its own recognition. */
export async function POST(req: Request) {
  if (!sarvamOn()) return Response.json({ error: 'SARVAM_API_KEY is not set' }, { status: 501 });
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof Blob) || file.size === 0) return Response.json({ error: 'no audio' }, { status: 400 });
  if (file.size > 8_000_000) return Response.json({ error: 'audio too long' }, { status: 413 });
  const l = form?.get('lang');
  const lang: Lang | null = l === 'en' || l === 'hi' || l === 'te' ? l : null;
  try {
    return Response.json(await speechToText(file, (file as File).name || 'speech.webm', lang));
  } catch (err) {
    console.warn('[sarvam] speech-to-text failed:', (err as Error).message);
    return Response.json({ error: 'speech-to-text failed' }, { status: 502 });
  }
}
