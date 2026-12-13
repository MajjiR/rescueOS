// ElevenLabs text to speech. The key stays on the server (ELEVENLABS_API_KEY).
// The multilingual model speaks Hindi and Telugu with any of these voices.
const MODEL = 'eleven_multilingual_v2';
const cache = new Map<string, Buffer>(); // the same sentence is paid for once

export const elevenOn = () => Boolean(process.env.ELEVENLABS_API_KEY?.trim());

export async function speechMp3(text: string, voiceId: string): Promise<Buffer> {
  const id = `${voiceId}:${text}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY!.trim(), 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: MODEL, voice_settings: { stability: 0.45, similarity_boost: 0.75, style: 0.3, use_speaker_boost: true } }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) throw new Error(`ElevenLabs answered ${r.status}`);
  const audio = Buffer.from(await r.arrayBuffer());
  if (cache.size > 300) cache.clear();
  cache.set(id, audio);
  return audio;
}
