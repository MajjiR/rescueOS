// Telegram followers and the Excel sheet. Telegram is replaced here, so nothing is sent.
// npx tsx scripts/test-connectors.ts
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

for (const k of ['SARVAM_API_KEY', 'OPENAI_API_KEY', 'OPEN_AI_API_KEY', 'DATABASE_URL', 'DATABASE_HOST']) delete process.env[k];
process.env.TELEGRAM_BOT_TOKEN = 'test-token';

let updates: object[] = [];
let sent: { chat_id: number; text: string }[] = [];
const blocked = new Set<number>();
globalThis.fetch = (async (url: string, init: RequestInit) => {
  const method = String(url).split('/').pop();
  const ok = (result: unknown) => Response.json({ ok: true, result });
  if (method === 'getMe') return ok({ username: 'voicelink_test_bot' });
  if (method === 'getUpdates') { const from = JSON.parse(init.body as string).offset; return ok(updates.filter((u) => (u as { update_id: number }).update_id >= from)); }
  if (method === 'sendDocument') { const f = init.body as FormData; sent.push({ chat_id: Number(f.get('chat_id')), text: (f.get('document') as File).name }); return ok({}); }
  const m = JSON.parse(init.body as string);
  if (blocked.has(m.chat_id)) return Response.json({ ok: false, description: 'Forbidden: bot was blocked by the user' }, { status: 403 });
  sent.push(m);
  return ok({});
}) as typeof fetch;

void (async () => {
  const { due, greet, tell } = await import('../lib/connectors');
  const { extract } = await import('../lib/extract');
  const { evaluate, operationSheet } = await import('../lib/excel');
  const { reportFacts } = await import('../lib/report');
  const { createOp, dispatch, getOp, resolve, say, setQuietAfter, snapshot } = await import('../lib/store');
  const { POST } = await import('../app/api/ops/[code]/telegram/route');

  const code = (await createOp('crowd', false, { name: 'Test <& Zone', center: { lat: 12.83, lng: 77.66 }, radius: 200 }))!;
  const op = getOp(code)!;
  const post = (body: object) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(body) }), { params: Promise.resolve({ code }) });
  const speak = (id: string, text: string) => say(op, { clientId: id, from: 'Radio 1', role: 'responder', unitId: null, text, lang: 'en', gps: null, kind: 'report', fields: extract(text) });
  const news = () => due(op, snapshot(op, null, 'http'));
  const types = async (chat: number, text: string) => {
    updates = [{ update_id: ++id, message: { text, chat: { id: chat, first_name: `P${chat}` } } }];
    (globalThis as unknown as { __telegram: { readAt: number } }).__telegram.readAt = 0;
    await greet(code);
  };
  let id = 10;

  // off: nothing to tell, and switching on does not bring up what is already there
  speak('a', 'Student unconscious at Gate A, need a doctor, critical');
  assert.equal(news().length, 0);
  assert.equal((await post({ on: true })).status, 200);
  assert.equal(news().length, 0);
  assert.equal((await post({ send: 'test' })).status, 400, 'nobody follows yet');

  // following
  await types(1, '/start');
  await types(2, `/start ${code}`);
  await types(1, '/start');
  await types(3, 'hello');
  assert.deepEqual(op.telegram!.people.map((p) => p.id), [1, 2]);
  assert.ok(sent[0].text.includes('Open now: 1') && sent[2].text.includes('already follow'));
  assert.equal(sent.length, 3, 'other words get no answer');

  // a new urgent task goes to both, once
  sent = [];
  speak('b', 'Fire at the Food Court, people trapped, critical');
  const n = news();
  assert.ok(n.some((x) => x.kind === 'new'));
  assert.equal(news().length, 0, 'told once');
  await tell(op, n);
  assert.deepEqual(sent.map((m) => m.chat_id), n.flatMap(() => [1, 2]));
  assert.ok(!sent[0].text.includes('SIMULATION') && sent[0].text.includes('Fire at the Food Court'));

  // a team that goes quiet, then closing
  setQuietAfter(op, 60);
  const i = op.incidents.at(-1)!;
  assert.ok(dispatch(op, i.id, op.units[0].id));
  for (const r of op.reports) if (r.incidentId === i.id) r.at -= 200_000;
  i.createdAt = op.reports.find((r) => r.incidentId === i.id)!.at;
  for (const d of op.dispatches) { d.updatedAt -= 100_000; d.createdAt -= 100_000; }
  op.telegram!.told.push(`new:${i.id}:${i.createdAt}`);
  assert.deepEqual(news().map((x) => x.kind), ['silent']);
  assert.equal(news().length, 0, 'one message for one silence');
  resolve(op, i.id);
  assert.deepEqual(news().map((x) => x.kind), ['done']);

  // somebody who blocked the bot is dropped, and /stop leaves
  blocked.add(2);
  assert.equal((await post({ send: 'test' })).status, 200);
  assert.deepEqual(op.telegram!.people.map((p) => p.id), [1]);
  sent = [];
  await post({ send: 'sheet' });
  assert.ok(sent[0].text.endsWith('.xlsx'));
  await types(1, '/stop');
  assert.equal(op.telegram!.people.length, 0);

  // the sheet: times and evaluation
  const f = reportFacts(op);
  const closed = f.actions.find((a) => a.resolvedAt)!;
  assert.equal(evaluate({ ...closed, priority: 1, askedAt: 0, respondedAt: 60_000, longestSilenceMs: 0 }, f).result, 'Good');
  assert.equal(evaluate({ ...closed, priority: 1, askedAt: 0, respondedAt: 180_000 }, f).result, 'Slow');
  assert.equal(evaluate({ ...closed, priority: 3, askedAt: f.madeAt - 1000, respondedAt: null }, f).result, 'Waiting');
  const bytes = operationSheet(op, f);
  assert.equal(String.fromCharCode(bytes[0], bytes[1]), 'PK');
  if (process.argv[2]) writeFileSync(process.argv[2], bytes);
  console.log('connectors: ok');
})().catch((e) => { console.error(e); process.exit(1); });
