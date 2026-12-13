import { elevenOn, speechMp3 } from '@/lib/elevenlabs';

// Only these voices can be asked for, so the endpoint cannot be used to make arbitrary speech.
const VOICES = new Set([
  'bIHbv24MWmeRgasZH58o', // Will: relaxed, friendly
  'CwhRBWXzGAHq8TQ4Fs17', // Roger: calm, steady
  'XrExE9yKIg1WjnnlVkGX', // Matilda: clear, professional
  'EXAVITQu4vr4xnSDxMaL', // Sarah: warm, reassuring
]);

export async function POST(req: Request) {
  if (!elevenOn()) return Response.json({ error: 'ELEVENLABS_API_KEY is not set' }, { status: 501 });
  const body = (await req.json().catch(() => null)) as { text?: string; voice?: string } | null;
  const text = body?.text?.trim().slice(0, 300);
  if (!text) return Response.json({ error: 'no text' }, { status: 400 });
  if (!body?.voice || !VOICES.has(body.voice)) return Response.json({ error: 'unknown voice' }, { status: 400 });
  try {
    const audio = await speechMp3(text, body.voice);
    return new Response(new Uint8Array(audio), { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=86400' } });
  } catch (err) {
    console.warn('[elevenlabs] speech failed:', (err as Error).message);
    return Response.json({ error: 'speech failed' }, { status: 502 });
  }
}
