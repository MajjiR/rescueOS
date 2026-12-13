// Sarvam AI on the server: speech-to-text, text-to-speech, translation and
// understanding. Used only when SARVAM_API_KEY is set; every caller has a
// fallback (the phone's built-in speech, the keyword rules) for when it is
// not set or a call fails. The key never leaves the server.
//
// API reference: https://docs.sarvam.ai
import { EMPTY_FIELDS, extract, intentOf } from './extract';
import { saysWarning } from './intent';
import { PLACES } from './scenarios';
import { NEEDS, type Fields, type Intent, type Lang, type Message, type Need, type Report, type Urgency } from './types';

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

// ---------- understanding (sarvam-105b) ----------

/** What is already known in the operation the message belongs to. */
export type Context = { about: string; places: string[]; open: { id: string; place: string | null; title: string }[] };

const system = (c?: Context) => `You read short radio messages from one live operation in India${c ? ` (${c.about})` : ''}. They may be in Hindi, Telugu, Marathi, Kannada, English or a mix.
Reply with one JSON object and nothing else:
{
  "kind": "request" | "warning" | "update" | "resolved" | "talk",
                               // request: something is needed or somebody must act. warning: a danger or a growing problem. update: progress on an open item.
                               // resolved: it plainly says something is over, fixed or no longer needed. talk: greetings, tests, questions, anything else.
  "task": string | null,       // for request or warning: a headline in English, at most 8 words, e.g. "Send a medical team", "Gas reading is high"
  "item": string | null,       // the id of the open item this message is about, or null
  "landmark": string | null,   // the place the speaker is reporting about, in English letters. null if none is named.
  "people": number | null,     // number of individual people mentioned
  "families": number | null,   // number of families or households
  "critical": number | null,   // how many are in a critical or life-threatening state
  "needs": string[],           // only from: ${NEEDS.join(', ')}
  "qty": object,               // stated quantities by need, e.g. {"water": 10, "stretcher": 2}. water is in litres, food in packets, others are counts. Omit a need with no stated number.
  "blocked": string[],         // roads or places said to be blocked, closed or flooded, in English letters
  "urgency": "critical" | "high" | "medium" | "low"
}
Rules:
- "fire" means a fire crew is needed. "rescue" means people are trapped, stuck or buried. "medical" means a doctor or first aid.
- urgency is critical for unconscious, not breathing, heavy bleeding, buried or drowning; high for trapped, injured, elderly, children, pregnant or fire; medium when there are other needs; low otherwise.
- "security" means guards or police are needed. "crowd" means crowding or crowd control. "repair" means something is broken or leaking.
- "not resolved", "almost done", "under control" and "will be fixed" are update, never resolved. Progress that also says the problem is over ("water reached, problem solved") is resolved. "Water is finished" or "पानी खत्म हो गया" means it ran out: that is a request.
- Never invent a number. Use null when it was not said.
- Write places like "Gate A" or "Pump 3" in that form.
- If a place matches one of these known places, use that exact spelling: ${(c?.places.length ? c.places : PLACES.map((p) => p.name)).join('; ')}.${
  c?.open.length ? `\nOpen items:\n${c.open.map((o) => `${o.id}: ${o.place ?? 'place not given'}, ${o.title}`).join('\n')}` : ''}`;

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 100_000 ? Math.round(v) : null);
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : null);

export type Understood = { fields: Fields; isReport: boolean; intent: Intent; itemId: string | null; source: 'sarvam' | 'rules' };

/** The model's answer, checked field by field. Anything malformed falls back to the rules. */
export async function understand(spokenText: string, context?: Context): Promise<Understood> {
  const ruled = intentOf(spokenText, context?.places);
  const fieldsByRule = extract(spokenText, context?.places);
  if (saysWarning(spokenText)) fieldsByRule.warning = true;
  const rules: Understood = {
    fields: fieldsByRule, isReport: ruled === 'report', intent: ruled, itemId: null, source: 'rules',
  };
  if (!sarvamOn()) return rules;
  try {
    const out = await call('/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key()}` },
      body: JSON.stringify({
        model: 'sarvam-105b',
        reasoning_effort: null,
        temperature: 0.1,
        max_tokens: 400,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: system(context) }, { role: 'user', content: spokenText.slice(0, 1500) }],
      }),
    }, 12_000);
    const raw = String(out.choices?.[0]?.message?.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '');
    const j = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));

    const needs = (Array.isArray(j.needs) ? j.needs : []).filter((n: unknown): n is Need => NEEDS.includes(n as Need));
    const qty: Fields['qty'] = {};
    for (const [k, v] of Object.entries(j.qty ?? {})) {
      const n = num(v);
      if (NEEDS.includes(k as Need) && n != null && n > 0) {
        qty[k as Need] = n;
        if (!needs.includes(k as Need)) needs.push(k as Need);
      }
    }
    const isKind = ['request', 'warning', 'update', 'resolved', 'talk'].includes(j.kind);
    const intent: Intent = !isKind ? rules.intent : j.kind === 'request' || j.kind === 'warning' ? 'report' : j.kind;
    // a known place keeps its exact name so it lands on the right map pin
    const named = text(j.landmark);
    const own = named ? context?.places.find((p) => p.toLowerCase() === named.toLowerCase()) : undefined;
    const known = named && !own ? PLACES.find((p) => p.name.toLowerCase() === named.toLowerCase()) : undefined;
    const fields: Fields = {
      ...EMPTY_FIELDS,
      landmark: own ?? known?.name ?? rules.fields.landmark ?? named,
      // zero means nobody was mentioned, not a count
      people: num(j.people) || null,
      families: num(j.families) || null,
      critical: num(j.critical) || null,
      needs,
      qty,
      blocked: (Array.isArray(j.blocked) ? j.blocked : []).map(text).filter((b: string | null): b is string => !!b).slice(0, 6)
        .map((b: string) => PLACES.find((p) => p.name.toLowerCase() === b.toLowerCase())?.name ?? b),
      urgency: (['critical', 'high', 'medium', 'low'] as Urgency[]).includes(j.urgency) ? j.urgency : rules.fields.urgency,
    };
    if (text(j.task)) fields.task = text(j.task);
    if (j.kind === 'warning' || rules.fields.warning) fields.warning = true;
    // never rank a case lower than the keyword rules would, and a critical person is always critical
    const rank: Urgency[] = ['low', 'medium', 'high', 'critical'];
    if (rank.indexOf(rules.fields.urgency) > rank.indexOf(fields.urgency)) fields.urgency = rules.fields.urgency;
    if (fields.critical) fields.urgency = 'critical';
    const itemId = context?.open.some((o) => o.id === j.item) ? (j.item as string) : null;
    return { fields, isReport: intent === 'report', intent, itemId, source: 'sarvam' };
  } catch (err) {
    console.warn('[sarvam] understanding failed, using keyword rules:', (err as Error).message);
    return rules;
  }
}
