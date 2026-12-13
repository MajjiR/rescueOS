// Radio gateway pipeline: a recording from a walkie-talkie arrives, is cleaned by
// the Python audio service, transcribed, understood, and filed as a report in the
// operation. Every stage is recorded so the command centre can show what happened,
// and a stage that cannot run says so instead of pretending it did.
import { contextOf, getOp, say } from './store';
import { sarvamOn, speechToText, toEnglish, understand } from './sarvam';
import type { Fields, Lang } from './types';

export type CleanReport = {
  duration_in_s: number;
  duration_out_s: number;
  snr_in_db: number;
  snr_out_db: number;
  peak_in_dbfs: number;
  peak_out_dbfs: number;
  trimmed_start_s: number;
  trimmed_end_s: number;
  speech_found: boolean;
};

export type Stage = 'cleaning' | 'transcribing' | 'awaiting-text' | 'understanding' | 'done' | 'failed';

export type Transmission = {
  id: string;
  code: string;
  at: number;
  source: string;
  bytes: number;
  stage: Stage;
  /** unavailable: the Python service could not be reached, so the raw audio was used */
  clean: { status: 'pending' | 'done' | 'unavailable' | 'failed'; report?: CleanReport; error?: string };
  transcript: string | null;
  transcriptBy: 'sarvam' | 'typed' | 'listener' | null;
  english: string | null;
  lang: Lang | null;
  fields: Fields | null;
  isReport: boolean | null;
  understoodBy: 'sarvam' | 'rules' | null;
  incidentId: string | null;
  outcome: 'resolved' | 'update' | null; // what it did to something already open
  error: string | null;
};

type Audio = { raw: Buffer; rawType: string; clean?: Buffer };

/** The radio listener (edge/), while it is connected: its channels and who is talking now. */
export type Listener = { at: number; channels: { name: string; freqMhz: number; talking: boolean; radio: string | null; words: string | null }[] };

/** Words the listener already has, so the recording is not transcribed twice. */
export type Heard = { id: string; text: string; lang: string };

type Db = { tx: Map<string, Transmission[]>; audio: Map<string, Audio>; seq: number; listeners: Map<string, Listener>; received: Map<string, Transmission> };
const g = globalThis as unknown as { __radio?: Db };
const db = (g.__radio ??= { tx: new Map(), audio: new Map(), seq: 0, listeners: new Map(), received: new Map() });

/** Only audio is kept: it is served back from this site, so a web page must never get in. */
export const isAudio = (type: string) => /^(audio\/[\w.+-]+|video\/webm|application\/octet-stream)$/.test(type);

const LISTENER_GONE_MS = 15_000;

export function setListener(code: string, body: unknown): boolean {
  if (!getOp(code)) return false;
  const list = (body as { channels?: unknown } | null)?.channels;
  const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
  const channels = (Array.isArray(list) ? list : []).slice(0, 64).map((c) => ({
    name: text(c?.name, 40) ?? 'Channel', freqMhz: Number(c?.freqMhz) || 0, talking: c?.talking === true, radio: text(c?.radio, 40), words: text(c?.words, 500),
  }));
  db.listeners.set(code, { at: Date.now(), channels });
  return true;
}

export function listenerOf(code: string): Listener | null {
  const l = db.listeners.get(code);
  return l && Date.now() - l.at < LISTENER_GONE_MS ? l : null;
}

const AUDIO_URL = () => process.env.AUDIO_SERVICE_URL?.trim() || 'http://localhost:8001';
const MAX_KEPT = 30;

export const listTransmissions = (code: string) => [...(db.tx.get(code) ?? [])].reverse();
export const findTransmission = (code: string, id: string) => db.tx.get(code)?.find((t: Transmission) => t.id === id) ?? null;
export const audioOf = (id: string) => db.audio.get(id) ?? null;

export async function audioServiceUp() {
  try {
    const r = await fetch(`${AUDIO_URL()}/health`, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch {
    return false;
  }
}

const toLang = (code: string): Lang => (code.startsWith('te') ? 'te' : code.startsWith('hi') ? 'hi' : 'en');

/** Accept a recording. Returns at once; the stages run in the background and the
 *  command centre polls the transmission to watch them. */
export function receive(code: string, raw: Buffer, rawType: string, source: string, lang: Lang | null, heard?: Heard): Transmission | null {
  if (!getOp(code)) return null;
  // the listener sends again when an answer is lost; that must not file a second report
  const before = heard && db.received.get(`${code}:${heard.id}`);
  if (before) return before;
  const id = `T${++db.seq}`;
  const tx: Transmission = {
    id, code, at: Date.now(), source, bytes: raw.length, stage: 'cleaning',
    clean: { status: 'pending' }, transcript: null, transcriptBy: null, english: null, lang,
    fields: null, isReport: null, understoodBy: null, incidentId: null, outcome: null, error: null,
  };
  const list = db.tx.get(code) ?? [];
  list.push(tx);
  db.tx.set(code, list);
  db.audio.set(id, { raw, rawType });
  while (list.length > MAX_KEPT) db.audio.delete(list.shift()!.id);
  if (heard) {
    db.received.set(`${code}:${heard.id}`, tx);
    tx.clean = { status: 'unavailable', error: 'Not needed: the radio listener transcribed the original recording.' };
    tx.transcriptBy = 'listener';
  }
  void (heard ? finish(tx, heard.text, toLang(heard.lang)) : run(tx, lang)).catch((e) => fail(tx, (e as Error).message));
  return tx;
}

function fail(tx: Transmission, why: string) {
  tx.stage = 'failed';
  tx.error = why;
}

async function run(tx: Transmission, lang: Lang | null) {
  const a = db.audio.get(tx.id)!;

  // 1. clean it (Python service). If it is down, carry on with the raw audio and say so.
  try {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(a.raw)], { type: a.rawType }), 'radio');
    const res = await fetch(`${AUDIO_URL()}/clean`, { method: 'POST', body: form, signal: AbortSignal.timeout(40_000) });
    if (res.ok) {
      a.clean = Buffer.from(await res.arrayBuffer());
      tx.clean = { status: 'done', report: JSON.parse(res.headers.get('x-clean-report') ?? 'null') ?? undefined };
      if (tx.clean.report && !tx.clean.report.speech_found) return fail(tx, 'No speech was heard in this recording.');
    } else {
      const why = ((await res.json().catch(() => null)) as { detail?: string } | null)?.detail ?? `audio service answered ${res.status}`;
      tx.clean = { status: 'failed', error: why };
      if (res.status === 422) return fail(tx, why);
    }
  } catch {
    tx.clean = { status: 'unavailable', error: 'Audio cleaning service is not running; the raw recording was used.' };
  }

  // 2. words. Without a Sarvam key nothing transcribes the radio audio, so wait for typed text.
  if (!sarvamOn()) {
    tx.stage = 'awaiting-text';
    return;
  }
  tx.stage = 'transcribing';
  const audio = a.clean ?? a.raw;
  const type = a.clean ? 'audio/wav' : a.rawType;
  const stt = await speechToText(new Blob([new Uint8Array(audio)], { type }), a.clean ? 'radio.wav' : 'radio', lang);
  if (!stt.text) return fail(tx, 'The speech engine heard no words.');
  tx.transcriptBy = 'sarvam';
  await finish(tx, stt.text, stt.language ? toLang(stt.language) : lang ?? 'en');
}

/** Words are known (heard or typed): understand them and file the report. */
export async function finish(tx: Transmission, text: string, lang: Lang) {
  tx.stage = 'understanding';
  tx.transcript = text;
  tx.lang = lang;
  const before = getOp(tx.code);
  const u = await understand(text, before ? contextOf(before) : undefined);
  tx.fields = u.fields;
  tx.isReport = u.isReport;
  tx.understoodBy = u.source;
  // judged by the letters: Marathi, Kannada and others arrive here too
  if (/[^\u0000-\u024F\u2000-\u206F]/.test(text)) tx.english = await toEnglish(text).catch(() => null);

  const op = getOp(tx.code);
  if (!op) return fail(tx, 'The operation no longer exists.');
  const clientId = `radio-${tx.id}`;
  const at = Date.now();
  say(op, {
    clientId, from: `Radio (${tx.source})`, role: 'responder', unitId: null, text, lang, gps: null,
    kind: u.isReport ? 'report' : 'talk', fields: u.fields, intent: u.intent, itemId: u.itemId, english: tx.english,
  });
  tx.incidentId = op.reports.find((r) => r.clientId === clientId)?.incidentId ?? null;
  if (!tx.incidentId) {
    const i = op.incidents.find((x) => x.updates.some((y) => y.from === `Radio (${tx.source})` && y.text === text && y.at >= at));
    const last = i?.updates.at(-1);
    if (i && last && last.kind !== 'reopened') Object.assign(tx, { incidentId: i.id, outcome: last.kind });
  }
  tx.stage = 'done';
}

/** The officer types what was said, when nothing transcribed it. */
export async function typeTranscript(code: string, id: string, text: string) {
  const tx = findTransmission(code, id);
  if (!tx || tx.stage !== 'awaiting-text' || !text.trim()) return null;
  tx.transcriptBy = 'typed';
  await finish(tx, text.trim().slice(0, 1500), tx.lang ?? 'en');
  return tx;
}
