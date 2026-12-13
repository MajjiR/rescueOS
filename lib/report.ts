// The one-page report. Every time and count is worked out here from what was recorded;
// the AI only puts it into words, and anything it says with a number not found here is dropped.
import { placeName } from './place';
import type { Op } from './store';

export type ReportAction = {
  id: string; title: string; place: string; priority: number; askedBy: string; askedAt: number; words: string;
  sent: string[]; respondedAt: number | null; resolvedAt: number | null; status: 'open' | 'resolved'; longestSilenceMs: number | null;
};
export type ReportFacts = {
  name: string; code: string; madeAt: number; from: number; to: number;
  messages: number; speakers: string[]; firstResponseMs: number | null; resolveMs: number | null; quietAfterSec: number;
  actions: ReportAction[]; timeline: { at: number; who: string; what: string; task: string }[];
};
export type ReportWords = { headline: string; summary: string; attention: string[]; by: 'openai' | 'rules' };

const mean = (ns: number[]) => (ns.length ? Math.round(ns.reduce((a, b) => a + b, 0) / ns.length) : null);

export function reportFacts(op: Pick<Op, 'incidents' | 'reports' | 'dispatches' | 'units' | 'messages' | 'name' | 'code' | 'createdAt' | 'quietAfterSec'>, now = Date.now()): ReportFacts {
  const actions = op.incidents.filter((i) => !i.dupOf).map((i): ReportAction => {
    const asked = op.reports.filter((r) => r.incidentId === i.id).sort((a, b) => a.at - b.at)[0];
    const sent = op.dispatches.filter((d) => d.incidentId === i.id);
    const resolvedAt = i.status === 'resolved' ? i.updates.findLast((u) => u.kind === 'resolved')?.at ?? null : null;
    const responses = [...sent.map((d) => d.createdAt), ...i.updates.filter((u) => u.kind !== 'reopened').map((u) => u.at)];
    const respondedAt = responses.length ? Math.min(...responses) : null;
    // the longest time without a word once somebody was on it
    let silence: number | null = null;
    if (respondedAt) {
      const marks = [...responses, ...sent.map((d) => d.updatedAt), i.heardAt ?? 0, resolvedAt ?? now].filter((t) => t >= respondedAt && t <= (resolvedAt ?? now)).sort((a, b) => a - b);
      silence = Math.max(0, ...marks.slice(1).map((t, k) => t - marks[k]));
    }
    return {
      id: i.id, title: i.title, place: placeName(i), priority: i.priority, askedBy: asked?.from ?? 'Unknown', askedAt: asked?.at ?? i.createdAt, words: asked?.english ?? asked?.transcript ?? '',
      sent: sent.map((d) => op.units.find((u) => u.id === d.unitId)?.name ?? d.unitId), respondedAt, resolvedAt, status: i.status, longestSilenceMs: silence,
    };
  }).sort((a, b) => a.askedAt - b.askedAt);

  const said = op.messages;
  const timeline = [
    ...actions.map((a) => ({ at: a.askedAt, who: a.askedBy, what: `Asked: ${a.title}, ${a.place}`, task: a.id })),
    ...op.dispatches.map((d) => ({ at: d.createdAt, who: 'Command', what: `Sent ${op.units.find((u) => u.id === d.unitId)?.name ?? d.unitId}`, task: d.incidentId })),
    ...op.incidents.filter((i) => !i.dupOf).flatMap((i) => i.updates.map((u) => ({
      at: u.at, who: u.from, what: `${{ update: 'Update', resolved: 'Resolved', reopened: 'Reopened' }[u.kind]}: ${i.title}, ${placeName(i)}`, task: i.id,
    }))),
  ].sort((a, b) => a.at - b.at);
  const times = [...said.map((m) => m.at), ...timeline.map((t) => t.at)];
  const gap = (pick: (a: ReportAction) => number | null) => mean(actions.flatMap((a) => { const t = pick(a); return t ? [t - a.askedAt] : []; }));
  return {
    name: op.name, code: op.code, madeAt: now, from: times.length ? Math.min(...times) : op.createdAt, // still going while anything is open
    to: times.length && actions.every((a) => a.status === 'resolved') ? Math.max(...times) : now,
    messages: said.filter((m) => m.kind === 'report' || m.kind === 'talk').length,
    speakers: [...new Set(said.filter((m) => m.role !== 'officer' && m.role !== 'system').map((m) => m.from))],
    firstResponseMs: gap((a) => a.respondedAt), resolveMs: gap((a) => a.resolvedAt), quietAfterSec: op.quietAfterSec, actions, timeline,
  };
}

/** "45 sec", "3 min 20 sec", "1 h 5 min" */
export const spell = (ms: number) => {
  const s = Math.round(ms / 1000), m = Math.floor(s / 60);
  return s < 60 ? `${s} sec` : m < 60 ? `${m} min${s % 60 ? ` ${s % 60} sec` : ''}` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};
export const at = (t: number, seconds = false) =>
  new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}), timeZone: 'Asia/Kolkata' });

/** The facts as the AI reads them, with every duration already worked out. */
export function factsText(f: ReportFacts): string {
  const open = f.actions.filter((a) => a.status === 'open').length;
  return [
    `Operation: ${f.name}`, `First message ${at(f.from)}, ${f.actions.some((a) => a.status === 'open') ? 'still going at' : 'last activity'} ${at(f.to)}, lasting ${spell(f.to - f.from)}.`,
    `${f.messages} messages from ${f.speakers.length} speakers. ${f.actions.length} actions: ${f.actions.length - open} resolved, ${open} still open.`,
    f.firstResponseMs != null ? `Average time to first response: ${spell(f.firstResponseMs)}.` : 'No response was recorded.',
    f.resolveMs != null ? `Average time to resolve: ${spell(f.resolveMs)}.` : 'Nothing was resolved.',
    'Actions:',
    ...f.actions.slice(0, 30).map((a, k) => `${k + 1}. ${a.title} | place: ${a.place} | priority ${a.priority} (1 is most urgent) | asked ${at(a.askedAt)} by ${a.askedBy}, words: "${a.words.slice(0, 160)}" | ${
      a.sent.length ? `sent ${a.sent.join(', ')}` : 'no team recorded as sent'} | ${a.respondedAt ? `first response after ${spell(a.respondedAt - a.askedAt)}` : 'no response recorded'} | ${
      a.resolvedAt ? `resolved ${at(a.resolvedAt)}, after ${spell(a.resolvedAt - a.askedAt)}` : `still open after ${spell(f.madeAt - a.askedAt)}`}${
      a.longestSilenceMs && a.longestSilenceMs >= f.quietAfterSec * 1000 ? ` | longest silence while being handled: ${spell(a.longestSilenceMs)}, over the ${spell(f.quietAfterSec * 1000)} limit` : ''}`),
  ].join('\n');
}

/** The same report without AI: plain, and always right. */
export function plainWords(f: ReportFacts): ReportWords {
  const open = f.actions.filter((a) => a.status === 'open'), done = f.actions.length - open.length;
  if (!f.actions.length) return { headline: 'Nothing has been asked for yet', summary: f.messages ? `${f.messages} messages were heard. None of them asked for anything.` : 'No messages have been heard.', attention: [], by: 'rules' };
  return {
    headline: open.length ? `${done} of ${f.actions.length} actions resolved, ${open.length} still open` : f.actions.length === 1 ? 'The one action was resolved' : `All ${f.actions.length} actions resolved`,
    summary: [
      `Between ${at(f.from)} and ${at(f.to)}, ${f.messages} messages led to ${f.actions.length} actions.`,
      f.firstResponseMs != null ? `The first response took ${spell(f.firstResponseMs)} on average.` : '', f.resolveMs != null ? `Resolving took ${spell(f.resolveMs)} on average.` : '',
    ].filter(Boolean).join(' '),
    attention: [
      ...open.map((a) => `${a.title}, ${a.place}: open for ${spell(f.madeAt - a.askedAt)}${a.respondedAt ? '' : ', nobody has responded'}.`),
      ...f.actions.filter((a) => a.longestSilenceMs && a.longestSilenceMs >= f.quietAfterSec * 1000).map((a) => `${a.title}, ${a.place}: ${spell(a.longestSilenceMs!)} without a word from the team.`),
    ].slice(0, 5),
    by: 'rules',
  };
}

/** Keep only sentences whose numbers are all in the facts. */
export function onlyKnownNumbers(text: string, facts: string): string {
  const known = new Set((facts.match(/\d+/g) ?? []).map(Number));
  return text.split(/(?<=[.!?])\s+/).filter((s) => (s.match(/\d+/g) ?? []).every((n) => known.has(Number(n)))).join(' ').trim();
}
