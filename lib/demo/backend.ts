// The public demo: the real dashboard and its real engine, running only in the visitor's browser.
// Calls the dashboard makes to /api and to the radio listener are answered here, so there is no
// login, no database, no AI key, and nothing a visitor types leaves their computer.
// What the radios say is a script, and so is how the AI reads it (lib/demo/story.ts).
import { answer } from '../answers';
import { operationSheet, sheetName, XLSX } from '../excel';
import { understand } from '../mind';
import { plainWords, reportFacts } from '../report';
import type { Transmission } from '../radio';
import {
  ack, broadcast, clearAll, createOp, dispatch, getOp, heardFrom, keepSeparate, listOps, merge, notOver, presence, removePlace, reopen, resolve, say,
  setPlace, setQuietAfter, setSim, setZone, snapshot, undoClear, type Op,
} from '../store';
import type { Changes, Incident, Lang, Need, Reading, Snapshot } from '../types';
import { namesFromMap } from '../zone-places';

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

const heard = new Map<string, Transmission[]>(); // newest first, for each operation
let talking: { channel: number; radio: string; words: string } | null = null;
let n = 0;

const currentOp = () => new URLSearchParams(window.location.search).get('op')?.toUpperCase() ?? '';
export const transmissions = (code: string) => heard.get(code) ?? [];

/** Forget an operation, so a story can be told again from the start. */
export function forget(code: string) {
  (globalThis as unknown as { __rescueos2?: Map<string, Op> }).__rescueos2?.delete(code);
  heard.delete(code);
}

/** Give an operation a fixed code, so a story always has the same address. */
export function rename(op: Op, code: string) {
  const ops = (globalThis as unknown as { __rescueos2: Map<string, Op> }).__rescueos2;
  ops.delete(op.code);
  op.code = code;
  ops.set(code, op);
}

export type Spoken = { source: string; text: string; lang?: Lang; english?: string; reading: Reading; changes?: (op: Op) => Partial<Changes> };

/** A radio message arrives: it is shown, and what it changes goes through the real engine. */
export function receive(op: Op, m: Spoken): Transmission {
  const tx: Transmission = {
    id: `demo-${++n}`, code: op.code, at: Date.now(), source: m.source, bytes: 0, stage: 'done', clean: { status: 'unavailable' }, transcript: m.text, transcriptBy: 'listener',
    english: m.english ?? null, lang: m.lang ?? 'en', fields: null, isReport: null, understoodBy: 'openai', reading: m.reading, incidentId: null, outcome: null, error: null,
  };
  heard.set(op.code, [tx, ...transmissions(op.code)]);
  if (m.reading.confidence === 'low') tx.stage = 'unclear';
  else file(op, tx, m.changes?.(op));
  return tx;
}

function file(op: Op, tx: Transmission, changes?: Partial<Changes>) {
  const from = `Radio (${tx.source})`, text = tx.transcript!, clientId = `radio-${tx.id}`, at = Date.now();
  say(op, {
    clientId, from, role: 'responder', unitId: null, text, lang: tx.lang ?? 'en', gps: null, kind: changes?.requests?.length ? 'report' : 'talk', english: tx.english,
    changes: { requests: [], progress: [], finished: [], teams: [], ...changes },
  });
  link(op, tx, from, at);
}

/** Find the task this message made or changed, so the panel can name it. */
function link(op: Op, tx: Transmission, from: string, at: number) {
  const text = tx.transcript, clientId = `radio-${tx.id}`;
  tx.stage = 'done';
  tx.incidentId = op.reports.find((r) => r.clientId === clientId)?.incidentId ?? null;
  if (tx.incidentId) return;
  const i = op.incidents.find((x) => x.updates.some((u) => u.from === from && u.text === text && u.at >= at));
  const last = i?.updates.at(-1);
  if (i && last && last.kind !== 'reopened') Object.assign(tx, { incidentId: i.id, outcome: last.kind });
}

/** The officer checked an unclear message. Their words are read by the app's keyword rules. */
export async function settle(op: Op, id: string, text: string | null) {
  const tx = transmissions(op.code).find((t) => t.id === id && t.stage === 'unclear');
  if (!tx) return false;
  tx.stage = 'done';
  if (!text) return true;
  const u = await understand(text);
  Object.assign(tx, { transcript: text, lang: 'en', english: null, reading: { ...u.reading, tag: tx.reading!.tag, topic: tx.reading!.topic, confidence: 'high', doubtful: [], likely: null, sayAgain: null } });
  const needs = u.fields.needs;
  // "Send 4 stretchers", where the rules alone would only say "stretcher"
  file(op, tx, u.isReport ? { requests: [{ fields: { ...u.fields, ...(needs.includes('stretcher') && u.fields.qty.stretcher ? { task: `Send ${u.fields.qty.stretcher} stretchers` } : {}) }, sameAs: null }] } : undefined);
  return true;
}

/** The words of a message appear one after another on its channel, as if somebody is talking. */
export async function talk(source: string, text: string, stopped = () => false) {
  const [channel, radio] = source.match(/\d+/g)!;
  const words = text.split(' ');
  for (let i = 1; i <= words.length && !stopped(); i++) {
    talking = { channel: Number(channel), radio: `Radio ${radio}`, words: words.slice(0, i).join(' ') };
    await pause(230);
  }
  if (!stopped()) await pause(500);
  talking = null;
}

// ---------- the officer's commands, by keyword: there is no AI in the demo ----------

const BEST: Partial<Record<Need, RegExp>> = { medical: /medical|doctor|nurs/i, ambulance: /ambulance/i, stretcher: /medical|ambulance/i, security: /security|police|patrol/i, crowd: /security|police/i, repair: /repair|mainten/i, water: /volunteer|supply/i, fire: /fire|crash/i };

function bestTeam(op: Op, i: Incident) {
  const free = op.units.filter((u) => !op.dispatches.some((d) => d.unitId === u.id && d.status !== 'done'));
  return i.fields.needs.map((need) => free.find((u) => BEST[need]?.test(u.name))).find(Boolean) ?? free[0];
}

function command(op: Op, text: string, snap: Snapshot): { reply: string; done: string[]; failed: string[] } {
  const low = text.toLowerCase();
  const open = snap.incidents.filter((i) => i.status === 'open' && !i.dupOf);
  const meant = open.find((i) => i.fields.landmark && low.includes(i.fields.landmark.toLowerCase()));
  const name = (i: Incident) => `${i.title}${i.fields.landmark && !i.title.includes(i.fields.landmark) ? `, ${i.fields.landmark}` : ''}`;
  const time = /(\d+|one|two|five|ten)\s*(minute|min|second|sec)/.exec(low);
  if (/alert|silence/.test(low) && time) {
    const count = { one: 1, two: 2, five: 5, ten: 10 }[time[1]] ?? Number(time[1]);
    const seconds = count * (time[2].startsWith('min') ? 60 : 1);
    return setQuietAfter(op, seconds) ? { reply: 'Done. You will be alerted when a team goes quiet for that long.', done: [`Alert after ${seconds} seconds of silence`], failed: [] } : { reply: 'Choose between 15 seconds and an hour.', done: [], failed: [] };
  }
  if (/^(please )?(send|dispatch)\b/.test(low)) {
    const i = meant ?? open.find((x) => !op.dispatches.some((d) => d.incidentId === x.id && d.status !== 'done'));
    if (!i) return { reply: 'Every open task already has a team.', done: [], failed: [] };
    const team = op.units.find((u) => low.includes(u.name.toLowerCase()) && !op.dispatches.some((d) => d.unitId === u.id && d.status !== 'done')) ?? bestTeam(op, i);
    if (!team || !dispatch(op, i.id, team.id)) return { reply: 'No team is free right now.', done: [], failed: [] };
    return { reply: `Sending ${team.name}.`, done: [`${team.name} sent: ${name(i)}`], failed: [] };
  }
  if (/\b(close|resolve|finish)\b/.test(low) && meant && resolve(op, meant.id)) return { reply: 'Closed.', done: [`Closed: ${name(meant)}`], failed: [] };
  return { reply: answer(text, snap), done: [], failed: [] };
}

// ---------- the dashboard's calls ----------

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const picture = (op: Op) => ({ ...snapshot(op, null, 'https'), phoneUrls: [] });

/* eslint-disable @typescript-eslint/no-explicit-any -- the same loose bodies the API accepts */
function change(op: Op, a: any): boolean {
  switch (a?.type) {
    case 'say': say(op, { ...a, changes: undefined }); return true;
    case 'presence': presence(op, a); return true;
    case 'merge': return merge(op, a.incidentId);
    case 'separate': return keepSeparate(op, a.incidentId);
    case 'resolve': return resolve(op, a.incidentId);
    case 'reopen': return reopen(op, a.incidentId);
    case 'notOver': return notOver(op, a.incidentId);
    case 'heardFrom': return heardFrom(op, a.incidentId);
    case 'quietAfter': return setQuietAfter(op, a.seconds);
    case 'pin': op.pinned = !!a.on; return true;
    case 'place': return setPlace(op, a.name, a.at);
    case 'removePlace': return removePlace(op, a.name);
    case 'findPlaces': void namesFromMap(op.code, op.zone); return true;
    case 'dispatch': return dispatch(op, a.incidentId, a.unitId);
    case 'ack': return ack(op, a.unitId, a.status, a.by || 'Responder');
    case 'broadcast': return broadcast(op, String(a.text ?? '').trim(), a.lang ?? 'en');
    case 'clearAll':
      if (!op.incidents.length && !op.messages.length) return false;
      clearAll(op);
      heard.set(`${op.code}~cleared`, transmissions(op.code));
      heard.delete(op.code);
      return true;
    case 'undoClear':
      if (!undoClear(op)) return false;
      heard.set(op.code, [...transmissions(op.code), ...transmissions(`${op.code}~cleared`)]);
      heard.delete(`${op.code}~cleared`);
      return true;
    case 'sim': return setSim(op, a);
    case 'zone': {
      const ok = setZone(op, a.center, a.radius, a.polygon);
      if (ok && !op.sim) void namesFromMap(op.code, op.zone, 2500);
      return ok;
    }
    default: return false;
  }
}

async function api(path: string, method: string, body: any): Promise<Response> {
  const [, , area, code, third] = path.split('/'); // "", "api", area, code, …
  if (area === 'voice' && !code) return new Promise(() => {}); // unknown, so the page says nothing about keys
  if (area === 'fo') return new Promise(() => {}); // no calls from the demo, so the button for one stays away
  if (area === 'ops' && !code) {
    if (method !== 'POST') return json(await listOps());
    const z = body?.zone;
    const made = await createOp(body?.scenarioId, !!body?.simulate, z ? { name: z.name || 'Zone', center: z.center ?? z.polygon?.[0], radius: z.radius ?? 0, polygon: z.polygon } : undefined);
    if (made && z) void namesFromMap(made, getOp(made)!.zone);
    return made ? json({ code: made }) : json({ error: 'unknown scenario' }, 400);
  }
  const op = code ? getOp(code) : undefined;
  if (!op) return json({ error: 'Not part of the demo' }, 404);
  if (area === 'ops') {
    if (third === 'ai') return json(command(op, String(body?.text ?? ''), picture(op)));
    if (third === 'excel') { const facts = reportFacts(op); return new Response(operationSheet(op, facts), { headers: { 'content-type': XLSX, 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(sheetName(facts))}` } }); }
    if (third === 'telegram') return json({ error: 'The demo sends nothing.' }, 400);
    if (third === 'report') { const facts = reportFacts(op); return json({ facts, words: plainWords(facts) }); }
    if (method !== 'POST') return json(picture(op));
    const ok = change(op, body);
    return json({ ok, snap: picture(op) }, ok ? 200 : 400);
  }
  if (area === 'radio') {
    if (third) return json({ ok: await settle(op, third, body?.ignore ? null : String(body?.text ?? '')) });
    if (method === 'POST') return json({ error: 'Recordings cannot be added in the demo.' }, 400);
    return json({ transmissions: transmissions(op.code), listener: listener(), audioService: false, transcription: 'sarvam' });
  }
  return json({ error: 'Not part of the demo' }, 404);
}

// ---------- the radio listener and its signal ----------

const CHANNELS = Array.from({ length: 10 }, (_, i) => ({ id: `c${i + 1}`, name: `Channel ${i + 1}`, freq_mhz: i < 7 ? 462.5625 + i * 0.025 : 462.9 + (i - 7) * 0.0625 * 4 }));
const radios: { id: string; name: string }[] = [];
const BAND = { rate: 2_048_000, centreMhz: 462.875 };
const BINS = 512;

const listener = () => ({
  at: Date.now(),
  channels: CHANNELS.map((c, i) => ({ name: c.name, freqMhz: c.freq_mhz, talking: talking?.channel === i + 1, radio: talking?.channel === i + 1 ? talking.radio : null, words: talking?.channel === i + 1 ? talking.words : null })),
});

/** One line of the signal: noise, and a peak on the channel that is talking. */
function spectrum() {
  const at = talking ? ((CHANNELS[talking.channel - 1].freq_mhz - BAND.centreMhz) / (BAND.rate / 1e6) + 0.5) * BINS : -99;
  let s = '';
  for (let i = 0; i < BINS; i++) s += String.fromCharCode(Math.round(60 + Math.random() * 7 + 62 * Math.exp(-((i - at) ** 2) / 5) * (0.85 + Math.random() * 0.15)));
  return btoa(s);
}

class Signal {
  onerror: (() => void) | null = null;
  private to: Record<string, ((e: MessageEvent) => void)[]> = {};
  private timer = setInterval(() => {
    const data = JSON.stringify({ spectrum: spectrum(), channels: CHANNELS.map((c, i) => ({ id: c.id, talking: talking?.channel === i + 1 })) });
    for (const f of this.to.frame ?? []) f(new MessageEvent('frame', { data }));
  }, 125);
  addEventListener(name: string, f: (e: MessageEvent) => void) { (this.to[name] ??= []).push(f); }
  close() { clearInterval(this.timer); }
}

function ear(path: string, body: any): Response {
  if (path === '/api/settings' && Array.isArray(body?.channels)) for (const c of body.channels) { const mine = CHANNELS.find((x) => x.id === c.id); if (mine) mine.name = String(c.name).slice(0, 40); }
  return json({ status: { state: 'listening', message: '' }, band: BAND, heard: CHANNELS.map((c) => c.id), settings: { channels: CHANNELS, rescue_code: currentOp() }, radios });
}

/** Answer the page's calls here from now on. Once per page. */
export function install() {
  const w = window as unknown as { __demo?: boolean };
  if (w.__demo) return;
  w.__demo = true;
  const outside = window.fetch.bind(window);
  const here = (u: URL) => u.origin === window.location.origin && u.pathname.startsWith('/api/');
  const local = (u: URL) => u.hostname === '127.0.0.1' && u.port === '8730';
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
    if (!here(url) && !local(url)) return outside(input, init);
    let body: unknown = null;
    if (typeof init?.body === 'string') try { body = JSON.parse(init.body); } catch { /* not ours to read */ }
    return local(url) ? ear(url.pathname, body) : api(url.pathname, init?.method ?? 'GET', body);
  };
  const Real = window.EventSource;
  window.EventSource = new Proxy(Real, { construct: (T, [url, opts]) => (local(new URL(url, window.location.href)) ? (new Signal() as unknown as EventSource) : new T(url, opts)) });
}
