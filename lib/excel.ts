// The Excel export of an operation: a time sheet of its tasks, everything that happened, and every
// message. Each sheet is a plain table with one heading row and ids, ready to load into a database.
// Written by hand because it needs so little: a zip of a few small XML files, not compressed.
// It also runs in the browser, for the public demo.
import { reportFacts, spell, type ReportAction, type ReportFacts } from './report';
import type { Op } from './store';

/** Minutes to the first response that count as good, by priority. Listed in the sheet itself. */
export const TARGET_MIN: Record<number, number> = { 1: 2, 2: 5, 3: 15, 4: 30 };

export function evaluate(a: ReportAction, f: { madeAt: number; quietAfterSec: number }): { result: 'Good' | 'Slow' | 'Waiting'; why: string } {
  const target = (TARGET_MIN[a.priority] ?? 30) * 60_000;
  const took = (a.respondedAt ?? f.madeAt) - a.askedAt;
  if (!a.respondedAt) return took > target ? { result: 'Slow', why: `Nobody has responded after ${spell(took)}` } : { result: 'Waiting', why: 'No response yet, still inside the target' };
  if (took > target) return { result: 'Slow', why: `First response took ${spell(took)}, the target is ${spell(target)}` };
  if (a.longestSilenceMs && a.longestSilenceMs >= f.quietAfterSec * 1000) return { result: 'Slow', why: `Answered in time, then ${spell(a.longestSilenceMs)} without a word` };
  return { result: 'Good', why: `First response in ${spell(took)}${a.resolvedAt ? ', and closed' : ', still open'}` };
}

type Cell = string | number | null | { time: number | null } | { minutes: number | null } | { head: string };

const xml = (s: string) => s.replace(/[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const IST = 5.5 * 3_600_000;
const num = (n: number, style = 0) => `<c s="${style}"><v>${n}</v></c>`;
const text = (s: string, style = 0) => `<c t="inlineStr" s="${style}"><is><t xml:space="preserve">${xml(s.slice(0, 30_000))}</t></is></c>`;
function cell(c: Cell): string {
  if (c === null) return '<c/>';
  if (typeof c === 'number') return num(c);
  if (typeof c === 'string') return text(c, 4);
  if ('head' in c) return text(c.head, 1);
  if ('time' in c) return c.time ? num((c.time + IST) / 86_400_000 + 25_569, 2) : '<c/>'; // days since 1900, Indian time
  return c.minutes === null ? '<c/>' : num(Math.round(c.minutes / 6000) / 10, 3);
}
const sheet = (widths: number[], rows: Cell[][], frozen: boolean) =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${
    frozen ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : ''}<cols>${
    widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r) => `<row>${r.map(cell).join('')}</row>`).join('')}</sheetData></worksheet>`;

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function zip(files: [string, string][]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], index: Uint8Array[] = [];
  let at = 0;
  const bytes = (...v: [number, 2 | 4][]) => { const o: number[] = []; for (const [n, size] of v) for (let i = 0; i < size; i++) o.push((n >>> (8 * i)) & 255); return Uint8Array.from(o); };
  for (const [name, content] of files) {
    const n = enc.encode(name), d = enc.encode(content);
    const shared: [number, 2 | 4][] = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [crc32(d), 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
    const head = bytes([0x04034b50, 4], ...shared);
    index.push(bytes([0x02014b50, 4], [20, 2], ...shared, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), n);
    parts.push(head, n, d);
    at += head.length + n.length + d.length;
  }
  const size = index.reduce((s, x) => s + x.length, 0);
  const all = [...parts, ...index, bytes([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2])];
  const out = new Uint8Array(all.reduce((s, x) => s + x.length, 0));
  let p = 0;
  for (const x of all) { out.set(x, p); p += x.length; }
  return out;
}

export const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const sheetName = (f: { name: string; madeAt: number }) =>
  `${f.name.replace(/[^\p{L}\p{M}\p{N} -]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Operation'} ${new Date(f.madeAt + IST).toISOString().slice(0, 16).replace('T', ' ').replace(':', '.')}.xlsx`;

/** Plain tables: nothing merged, nothing empty above the headings. */
export function operationSheet(op: Op, f: ReportFacts = reportFacts(op)): Uint8Array<ArrayBuffer> {
  const h = (s: string): Cell => ({ head: s });
  const judged = f.actions.map((a) => ({ a, e: evaluate(a, f) }));
  const tasks: Cell[][] = [
    ['Operation', 'Task ID', 'Task', 'Place', 'Priority', 'Asked by', 'What was said', 'Asked at', 'Team sent', 'First response at', 'Minutes to respond', 'Closed at', 'Minutes to close', 'Longest silence (min)', 'Status', 'Evaluation', 'Why'].map(h),
    ...judged.map(({ a, e }): Cell[] => [
      f.code, a.id, a.title, a.place, a.priority, a.askedBy, a.words, { time: a.askedAt }, a.sent.join(', '), { time: a.respondedAt }, { minutes: a.respondedAt && a.respondedAt - a.askedAt },
      { time: a.resolvedAt }, { minutes: a.resolvedAt && a.resolvedAt - a.askedAt }, { minutes: a.longestSilenceMs }, a.status === 'open' ? 'Open' : 'Closed', e.result, e.why,
    ]),
  ];
  const count = (r: string) => judged.filter((j) => j.e.result === r).length;
  const open = f.actions.filter((a) => a.status === 'open').length;
  const summary: Cell[][] = [
    [h('Operation'), f.name], [h('Made at'), { time: f.madeAt }], [h('First message'), { time: f.from }],
    [h('Messages'), f.messages], [h('Tasks'), f.actions.length], [h('Closed'), f.actions.length - open], [h('Still open'), open],
    [h('Average minutes to respond'), { minutes: f.firstResponseMs }], [h('Average minutes to close'), { minutes: f.resolveMs }],
    [], [h('Evaluation'), h('Tasks')], ['Good', count('Good')], ['Slow', count('Slow')], ['Waiting', count('Waiting')],
    [], [h('Priority'), h('Respond within (minutes)')], ...Object.entries(TARGET_MIN).map(([p, m]): Cell[] => [Number(p), m]),
    [], [`A task is also marked Slow when its team says nothing for ${spell(f.quietAfterSec * 1000)}. Times are Indian time.`],
  ];
  const events: Cell[][] = [['Operation', 'Time', 'Task ID', 'Who', 'What happened'].map(h), ...f.timeline.map((t): Cell[] => [f.code, { time: t.at }, t.task, t.who, t.what])];
  const taskOf = new Map(op.reports.map((r) => [r.id, r.incidentId]));
  const messages: Cell[][] = [
    ['Operation', 'Message ID', 'Time', 'From', 'Kind', 'Language', 'Words', 'In English', 'Task ID'].map(h),
    ...op.messages.map((m): Cell[] => [f.code, m.id, { time: m.at }, m.from, m.kind, m.lang, m.text, m.english ?? (m.lang === 'en' ? m.text : null), (m.reportId && taskOf.get(m.reportId)) || null]),
  ];
  const names = ['Tasks', 'Events', 'Messages', 'Summary'];
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg = 'http://schemas.openxmlformats.org/package/2006', main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', part = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return zip([
    ['[Content_Types].xml', `${x}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${part}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${part}.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${part}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${x}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${x}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${x}<Relationships xmlns="${pkg}/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId9" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    // styles, in order: plain, heading, time, one decimal, wrapped text
    ['xl/styles.xml', `${x}<styleSheet xmlns="${main}"><numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd\\ hh:mm:ss"/><numFmt numFmtId="165" formatCode="0.0"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>`],
    ['xl/worksheets/sheet1.xml', sheet([11, 9, 28, 20, 9, 22, 48, 20, 22, 20, 19, 20, 17, 21, 10, 12, 44], tasks, true)],
    ['xl/worksheets/sheet2.xml', sheet([11, 20, 9, 24, 70], events, true)],
    ['xl/worksheets/sheet3.xml', sheet([11, 12, 20, 24, 10, 10, 60, 60, 9], messages, true)],
    ['xl/worksheets/sheet4.xml', sheet([30, 34], summary, false)],
  ]);
}
