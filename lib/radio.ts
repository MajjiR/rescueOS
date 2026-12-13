// Radio gateway pipeline: a recording from a walkie-talkie arrives, is cleaned by
// the Python audio service, transcribed, understood, and filed as a report in the
// operation. Every stage is recorded so the command centre can show what happened,
// and a stage that cannot run says so instead of pretending it did.
import { createHash, randomBytes } from 'node:crypto';
import { dbOn, pool, ready } from './db';
import { contextOf, hasOp, say, withOp } from './store';
import { mustCheck, understand } from './mind';
import { englishOf, sarvamOn, speechToText } from './sarvam';
import type { Fields, Lang, Reading } from './types';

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

export type Stage = 'cleaning' | 'transcribing' | 'awaiting-text' | 'understanding' | 'unclear' | 'done' | 'failed';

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
  understoodBy: 'openai' | 'rules' | null;
  reading?: Reading | null; // missing on recordings from before it was kept
  incidentId: string | null;
  outcome: 'resolved' | 'update' | null; // what it did to something already open
  error: string | null;
  /** the words the radio listener sent with it, if any */
  heard?: Heard;
  /** set on the answer when this recording had already been received */
  repeat?: boolean;
};

type Audio = { raw: Buffer; rawType: string; clean?: Buffer };

/** The radio listener (edge/), while it is connected: its channels and who is talking now. */
export type Listener = { at: number; channels: { name: string; freqMhz: number; talking: boolean; radio: string | null; words: string | null }[] };

/** Words the listener already has, so the recording is not transcribed twice. */
export type Heard = { id: string; text: string; lang: string };

/** Only audio is kept: it is served back from this site, so a web page must never get in. */
export const isAudio = (type: string) => /^(audio\/[\w.+-]+|video\/webm|application\/octet-stream)$/.test(type);

const LISTENER_GONE_MS = 15_000;

// In memory for local dev; in Postgres (table radio_tx) when a database is set,
// so every server instance sees each stage as it happens.
type Mem = { tx: Map<string, Transmission[]>; audio: Map<string, Audio>; listeners: Map<string, Listener> };
const g = globalThis as unknown as { __radioMem?: Mem };
const mem = (g.__radioMem ??= { tx: new Map(), audio: new Map(), listeners: new Map() });

export async function setListener(code: string, body: unknown): Promise<boolean> {
  if (!(await hasOp(code))) return false;
  const list = (body as { channels?: unknown } | null)?.channels;
  const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
  const channels = (Array.isArray(list) ? list : []).slice(0, 64).map((c) => ({
    name: text(c?.name, 40) ?? 'Channel', freqMhz: Number(c?.freqMhz) || 0, talking: c?.talking === true, radio: text(c?.radio, 40), words: text(c?.words, 500),
  }));
  const l: Listener = { at: Date.now(), channels };
  if (dbOn()) {
    await pool().query('insert into radio_listener (code, at, data) values ($1, $2, $3) on conflict (code) do update set at = $2, data = $3', [code, l.at, JSON.stringify(l)]);
  } else mem.listeners.set(code, l);
  return true;
}

export async function listenerOf(code: string): Promise<Listener | null> {
  let l: Listener | null | undefined;
  if (dbOn()) {
    await ready();
    l = (await pool().query('select data from radio_listener where code = $1', [code])).rows[0]?.data;
  } else l = mem.listeners.get(code);
  return l && Date.now() - l.at < LISTENER_GONE_MS ? l : null;
}

const AUDIO_URL = () => process.env.AUDIO_SERVICE_URL?.trim() || 'http://localhost:8001';
const MAX_KEPT = 30;

export async function listTransmissions(code: string): Promise<Transmission[]> {
  if (!dbOn()) return [...(mem.tx.get(code) ?? [])].reverse();
  await ready();
  const r = await pool().query('select data from radio_tx where code = $1 order by at desc limit $2', [code, MAX_KEPT]);
  return r.rows.map((x) => x.data);
}

/** Put the recordings of an operation aside, or bring them back. Those put aside before go for good. */
export async function clearTransmissions(code: string, undo = false) {
  const aside = `${code}~cleared`, [from, to] = undo ? [aside, code] : [code, aside];
  if (dbOn()) {
    await ready();
    if (!undo) await pool().query('delete from radio_tx where code = $1', [aside]);
    await pool().query('update radio_tx set code = $2 where code = $1', [from, to]);
    return;
  }
  if (!undo) for (const t of mem.tx.get(aside) ?? []) mem.audio.delete(t.id);
  mem.tx.set(to, [...(mem.tx.get(from) ?? []), ...(undo ? mem.tx.get(to) ?? [] : [])]);
  mem.tx.delete(from);
}

export async function findTransmission(code: string, id: string): Promise<Transmission | null> {
  if (!dbOn()) return mem.tx.get(code)?.find((t: Transmission) => t.id === id) ?? null;
  await ready();
  const r = await pool().query('select data from radio_tx where code = $1 and id = $2', [code, id]);
  return r.rows[0]?.data ?? null;
}

export async function audioOf(id: string): Promise<Audio | null> {
  if (!dbOn()) return mem.audio.get(id) ?? null;
  await ready();
  const r = await pool().query('select raw, raw_type, clean from radio_tx where id = $1', [id]);
  const a = r.rows[0];
  return a ? { raw: a.raw, rawType: a.raw_type, clean: a.clean ?? undefined } : null;
}

/** Record the transmission's current stage so the command centre sees it. */
async function save(tx: Transmission) {
  if (!dbOn()) return; // memory mode mutates the stored object directly
  await pool().query('update radio_tx set data = $2 where id = $1', [tx.id, JSON.stringify(tx)]);
}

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
export async function receive(code: string, raw: Buffer, rawType: string, source: string, lang: Lang | null, heard?: Heard): Promise<Transmission | null> {
  if (!(await hasOp(code))) return null;
  // The listener sends again when an answer is lost; that must not file a second report.
  // Its recordings get an id made from its own id, so the database refuses the repeat.
  const id = heard ? `L${createHash('sha256').update(`${code}:${heard.id}`).digest('hex').slice(0, 12)}` : `T${randomBytes(4).toString('hex')}`;
  const repeat = heard ? await findTransmission(code, id) : null;
  if (repeat) return { ...repeat, repeat: true } as Transmission;
  const tx: Transmission = {
    id, code, at: Date.now(), source, bytes: raw.length, stage: 'cleaning',
    clean: { status: 'pending' }, transcript: null, transcriptBy: null, english: null, lang,
    fields: null, isReport: null, understoodBy: null, incidentId: null, outcome: null, error: null,
  };
  if (heard) {
    tx.clean = { status: 'unavailable', error: 'Not needed: the radio listener transcribed the original recording.' };
    tx.transcriptBy = 'listener';
    tx.heard = heard;
  }
  if (dbOn()) {
    await ready();
    const r = await pool().query('insert into radio_tx (id, code, at, data, raw, raw_type) values ($1, $2, $3, $4, $5, $6) on conflict (id) do nothing',
      [id, code, tx.at, JSON.stringify(tx), raw, rawType]);
    if (!r.rowCount) return { ...(await findTransmission(code, id))!, repeat: true } as Transmission;
    await pool().query('delete from radio_tx where code = $1 and id not in (select id from radio_tx where code = $1 order by at desc limit $2)', [code, MAX_KEPT]);
  } else {
    const list = mem.tx.get(code) ?? [];
    list.push(tx);
    mem.tx.set(code, list);
    mem.audio.set(id, { raw, rawType });
    while (list.length > MAX_KEPT) mem.audio.delete(list.shift()!.id);
  }
  return tx;
}

/** Run the stages. The route schedules this with after(), so it keeps going once
 *  the 202 has been sent, and every stage is saved as it is reached. */
export async function runTransmission(tx: Transmission) {
  if (tx.repeat) return;
  const job = tx.heard ? finish(tx, tx.heard.text, toLang(tx.heard.lang)) : run(tx, tx.lang);
  await job.catch((e) => fail(tx, (e as Error).message));
}

async function fail(tx: Transmission, why: string) {
  tx.stage = 'failed';
  tx.error = why;
  await save(tx).catch(() => {});
}

async function run(tx: Transmission, lang: Lang | null) {
  const a = (await audioOf(tx.id))!;

  // 1. clean it (Python service). If it is down, carry on with the raw audio and say so.
  try {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(a.raw)], { type: a.rawType }), 'radio');
    const res = await fetch(`${AUDIO_URL()}/clean`, { method: 'POST', body: form, signal: AbortSignal.timeout(40_000) });
    if (res.ok) {
      a.clean = Buffer.from(await res.arrayBuffer());
      if (dbOn()) await pool().query('update radio_tx set clean = $2 where id = $1', [tx.id, a.clean]);
      else { const m = mem.audio.get(tx.id); if (m) m.clean = a.clean; }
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
    return save(tx);
  }
  tx.stage = 'transcribing';
  await save(tx);
  const audio = a.clean ?? a.raw;
  const type = a.clean ? 'audio/wav' : a.rawType;
  const stt = await speechToText(new Blob([new Uint8Array(audio)], { type }), a.clean ? 'radio.wav' : 'radio', lang);
  if (!stt.text) return fail(tx, 'The speech engine heard no words.');
  tx.transcriptBy = 'sarvam';
  await finish(tx, stt.text, stt.language ? toLang(stt.language) : lang ?? 'en');
}

/** Words are known (heard or typed): understand them and file the report. */
export async function finish(tx: Transmission, text: string, lang: Lang, confirmed = false) {
  tx.stage = 'understanding';
  tx.transcript = text;
  tx.lang = lang;
  await save(tx);
  // Sarvam turns other languages into English; OpenAI then reads both
  const [before, english] = await Promise.all([withOp(tx.code, contextOf), englishOf(text)]);
  tx.english = english;
  const u = await understand(text, before?.result && { ...before.result, sender: `Radio (${tx.source})`, confirmed }, english);
  tx.fields = u.fields;
  tx.isReport = u.isReport;
  tx.understoodBy = u.source;
  tx.reading = u.reading;
  if (!confirmed && mustCheck(u)) {
    // too unclear to act on: nothing is filed until somebody checks it, or it is said again
    tx.stage = 'unclear';
    return save(tx);
  }

  const clientId = `radio-${tx.id}`;
  const at = Date.now();
  const done = await withOp(tx.code, (op): Pick<Transmission, 'incidentId' | 'outcome'> => {
    say(op, {
      clientId, from: `Radio (${tx.source})`, role: 'responder', unitId: null, text, lang, gps: null,
      kind: u.isReport ? 'report' : 'talk', fields: u.fields, intent: u.intent, itemId: u.itemId, english: tx.english, changes: u.changes, readings: u.readings,
    });
    const filed = op.reports.find((r) => r.clientId === clientId)?.incidentId;
    if (filed) return { incidentId: filed, outcome: null };
    const i = op.incidents.find((x) => x.updates.some((y) => y.from === `Radio (${tx.source})` && y.text === text && y.at >= at));
    const last = i?.updates.at(-1);
    return i && last && last.kind !== 'reopened' ? { incidentId: i.id, outcome: last.kind } : { incidentId: null, outcome: null };
  });
  if (!done) return fail(tx, 'The operation no longer exists.');
  Object.assign(tx, done.result);
  tx.stage = 'done';
  await save(tx);
  if (tx.incidentId) await saidAgain(tx);
}

const REPEAT_MS = 5 * 60_000;

/** A clear message settles the unclear ones just before it on the same channel: that was them, said again. */
async function saidAgain(tx: Transmission) {
  const channel = (t: Transmission) => t.source.split(',')[0];
  for (const t of await listTransmissions(tx.code)) {
    if (t.stage !== 'unclear' || channel(t) !== channel(tx) || t.at > tx.at || tx.at - t.at > REPEAT_MS) continue;
    t.stage = 'done';
    await save(t);
  }
}

/** The officer has checked an unclear message: the right words, or null to leave it. */
export async function settle(code: string, id: string, text: string | null) {
  const tx = await claim(code, id, 'unclear', text ? 'understanding' : 'done');
  if (!tx) return null;
  if (text) await finish(tx, text, 'en', true);
  return tx;
}

/** Take a waiting recording, so two officers answering at once cannot file it twice. */
async function claim(code: string, id: string, from: Stage, to: Stage): Promise<Transmission | null> {
  if (dbOn()) {
    await ready();
    const r = await pool().query(`update radio_tx set data = jsonb_set(data, '{stage}', to_jsonb($4::text)) where code = $1 and id = $2 and data->>'stage' = $3 returning data`, [code, id, from, to]);
    return r.rows[0]?.data ?? null;
  }
  const tx = await findTransmission(code, id);
  if (tx?.stage !== from) return null;
  tx.stage = to;
  return tx;
}

/** The officer types what was said, when nothing transcribed it. */
export async function typeTranscript(code: string, id: string, text: string) {
  if (!text.trim()) return null;
  const tx = await claim(code, id, 'awaiting-text', 'understanding');
  if (!tx) return null;
  tx.transcriptBy = 'typed';
  await finish(tx, text.trim().slice(0, 1500), tx.lang ?? 'en', true);
  return tx;
}
