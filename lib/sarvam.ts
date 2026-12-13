// Sarvam AI on the server, for languages: speech-to-text, text-to-speech and
// translation. What the words mean is decided in lib/mind.ts. Used only when
// SARVAM_API_KEY is set; every caller has a fallback for when it is not set or
// a call fails. The key never leaves the server.
//
// API reference: https://docs.sarvam.ai
import { PLACES } from './scenarios';
import type { Lang, Message, Report } from './types';

const BASE = 'https://api.sarvam.ai';
const LOCALE: Record<Lang, string> = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN' };
const key = () => process.env.SARVAM_API_KEY?.trim() ?? '';

export const sarvamOn = () => key().length > 0;

async function call(path: string, init: RequestInit, ms = 15_000) {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { 'api-subscription-key': key(), ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(ms),
  });
  if (!res.ok) throw new Error(`Sarvam ${path} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

// ---------- speech to text (saaras:v4) ----------

// the type labels the speech-to-text endpoint accepts (from its own error message)
const AUDIO_TYPES = new Set([
  'audio/webm', 'video/webm', 'audio/ogg', 'audio/opus', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/x-aac',
  'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/flac', 'audio/x-flac', 'audio/amr',
]);

// place names the recogniser should expect to hear (the API takes up to 50)
const KEYTERMS = JSON.stringify(PLACES.map((p) => p.name).slice(0, 50));

export async function speechToText(audio: Blob, filename: string, lang: Lang | null) {
  // Browsers label recordings like "audio/webm; codecs=opus". Sarvam accepts the
  // audio but rejects any label with parameters, so send the bare type.
  const bare = audio.type.split(';')[0].trim().toLowerCase();
  const type = AUDIO_TYPES.has(bare) ? bare : 'application/octet-stream';
  const form = new FormData();
  form.append('file', new Blob([await audio.arrayBuffer()], { type }), filename);
  form.append('model', 'saaras:v4');
  form.append('language_code', lang ? LOCALE[lang] : 'unknown');
  form.append('keyterms', KEYTERMS);
  const out = await call('/speech-to-text', { method: 'POST', body: form }, 25_000);
  return { text: String(out.transcript ?? '').trim(), language: String(out.language_code ?? '') };
}

// ---------- text to speech (bulbul:v3) ----------

const spoken = new Map<string, Buffer>(); // prompts repeat; do not pay for the same sentence twice

export async function textToSpeech(text: string, lang: Lang): Promise<Buffer> {
  const id = `${lang}:${text}`;
  const hit = spoken.get(id);
  if (hit) return hit;
  const out = await call('/text-to-speech', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: text.slice(0, 2400), language_code: LOCALE[lang], model: 'bulbul:v3', output_audio_codec: 'mp3', pace: 1.1 }),
  });
  const audio = Buffer.from((out.audios as string[]).join(''), 'base64');
  if (spoken.size > 300) spoken.clear();
  spoken.set(id, audio);
  return audio;
}

// ---------- translation to English for the officer (mayura:v1) ----------

const translated = new Map<string, string>();

export async function toEnglish(text: string): Promise<string | null> {
  const hit = translated.get(text);
  if (hit) return hit;
  const out = await call('/translate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ input: text.slice(0, 1000), source_language_code: 'auto', target_language_code: 'en-IN', model: 'mayura:v1' }),
  });
  const english = String(out.translated_text ?? '').trim();
  if (!english) return null;
  if (translated.size > 500) translated.clear();
  translated.set(text, english);
  return english;
}

/** The English of something said in another script, or null when it is already in Latin letters. */
export const englishOf = (text: string): Promise<string | null> =>
  sarvamOn() && /[^\u0000-\u024F\u2000-\u206F]/.test(text) ? toEnglish(text).catch(() => null) : Promise.resolve(null);

const asked = new Set<string>();

/** Give the officer an English line under anything said in Telugu or Hindi.
 *  Runs in the background; each message is tried once. */
export async function translateMissing(code: string, messages: Message[], reports: Report[], save?: (code: string, messageId: string, reportId: string | null, english: string) => unknown) {
  if (!sarvamOn()) return;
  const jobs: Promise<unknown>[] = [];
  for (const m of messages) {
    if (m.english || (m.kind !== 'report' && m.kind !== 'talk')) continue;
    if (!/[^\u0000-\u024F]/.test(m.text)) continue; // already in Latin letters, whatever language was selected
    const id = `${code}:${m.id}`;
    if (asked.has(id)) continue;
    asked.add(id);
    jobs.push(toEnglish(m.text)
      .then((english) => {
        if (!english) return;
        m.english = english;
        const r = reports.find((x) => x.id === m.reportId);
        if (r) r.english = english;
        return save?.(code, m.id, m.reportId ?? null, english);
      })
      .catch((err) => console.warn('[sarvam] translation failed:', (err as Error).message)));
  }
  return Promise.all(jobs); // so the server can stay awake until they are saved
}
