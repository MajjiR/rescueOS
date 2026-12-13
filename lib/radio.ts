// Radio gateway pipeline: a recording from a walkie-talkie arrives, is cleaned by
// the Python audio service, transcribed, understood, and filed as a report in the
// operation. Every stage is recorded so the command centre can show what happened,
// and a stage that cannot run says so instead of pretending it did.
import { hasOp, say, withOp } from './store';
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
  transcriptBy: 'sarvam' | 'typed' | null;
  english: string | null;
  lang: Lang | null;
  fields: Fields | null;
  isReport: boolean | null;
  understoodBy: 'sarvam' | 'rules' | null;
  incidentId: string | null;
  error: string | null;
};

type Audio = { raw: Buffer; rawType: string; clean?: Buffer };

const g = globalThis as unknown as { __radio?: { tx: Map<string, Transmission[]>; audio: Map<string, Audio>; seq: number } };
const db = (g.__radio ??= { tx: new Map(), audio: new Map(), seq: 0 });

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
export async function receive(code: string, raw: Buffer, rawType: string, source: string, lang: Lang | null): Promise<Transmission | null> {
  if (!(await hasOp(code))) return null;
  const id = `T${++db.seq}`;
  const tx: Transmission = {
    id, code, at: Date.now(), source, bytes: raw.length, stage: 'cleaning',
    clean: { status: 'pending' }, transcript: null, transcriptBy: null, english: null, lang,
    fields: null, isReport: null, understoodBy: null, incidentId: null, error: null,
  };
  const list = db.tx.get(code) ?? [];
  list.push(tx);
  db.tx.set(code, list);
  db.audio.set(id, { raw, rawType });
  while (list.length > MAX_KEPT) db.audio.delete(list.shift()!.id);
  void run(tx, lang).catch((e) => fail(tx, (e as Error).message));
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
  const u = await understand(text);
  tx.fields = u.fields;
  tx.isReport = u.isReport;
  tx.understoodBy = u.source;
  if (lang !== 'en') tx.english = await toEnglish(text).catch(() => null);

  const clientId = `radio-${tx.id}`;
  const done = await withOp(tx.code, (op) => {
    say(op, {
      clientId, from: `Radio (${tx.source})`, role: 'responder', unitId: null, text, lang, gps: null,
      kind: u.isReport ? 'report' : 'talk', fields: u.isReport ? u.fields : undefined,
    });
    return op.reports.find((r) => r.clientId === clientId)?.incidentId ?? null;
  });
  if (!done) return fail(tx, 'The operation no longer exists.');
  tx.incidentId = done.result;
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
