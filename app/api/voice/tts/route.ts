import { sarvamOn, textToSpeech } from '@/lib/sarvam';
import type { Lang } from '@/lib/types';

/** Text in, spoken audio (mp3) out. 501 when no key is set: the phone then uses its own voices. */
export async function POST(req: Request) {
  if (!sarvamOn()) return Response.json({ error: 'SARVAM_API_KEY is not set' }, { status: 501 });
  const body = (await req.json().catch(() => null)) as { text?: string; lang?: Lang } | null;
  const text = body?.text?.trim();
  if (!text) return Response.json({ error: 'no text' }, { status: 400 });
  const lang: Lang = body?.lang === 'hi' || body?.lang === 'te' ? body.lang : 'en';
  try {
    const audio = await textToSpeech(text, lang);
    return new Response(new Uint8Array(audio), { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' } });
  } catch (err) {
    console.warn('[sarvam] text-to-speech failed:', (err as Error).message);
    return Response.json({ error: 'text-to-speech failed' }, { status: 502 });
  }
}
