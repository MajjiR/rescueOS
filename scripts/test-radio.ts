// Checks for the radio route: what the listener in edge/ sends, and what must be refused.
// Run with no key, so the keyword rules do the understanding.  npx tsx scripts/test-radio.ts
import assert from 'node:assert/strict';
import { GET, POST, PUT } from '../app/api/radio/[code]/route';
import { POST as callHospital } from '../app/api/fo/route';
import { createOp, dispatch, getOp } from '../lib/store';

for (const k of ['SARVAM_API_KEY', 'OPENAI_API_KEY', 'OPEN_AI_API_KEY']) delete process.env[k];
process.env.AUDIO_SERVICE_URL = 'http://127.0.0.1:9'; // nothing is there
const ctx = (code: string) => ({ params: Promise.resolve({ code }) });
const url = 'http://localhost/api/radio/x';

function clip(id: string, text: string, textLang = 'en', type = 'audio/wav') {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(64)], { type }), 'clip.wav');
  form.append('source', 'Medical, Radio 2');
  form.append('text', text);
  form.append('textLang', textLang);
  form.append('id', id);
  return new Request(url, { method: 'POST', body: form });
}

async function main() {
  const code = (await createOp('fire', false))!;
  const op = getOp(code)!;
  const feed = async () => (await GET(new Request(url), ctx(code))).json();
  const settle = () => new Promise((r) => setTimeout(r, 50));

  // words from the listener are filed without being transcribed again
  assert.equal((await POST(clip('a', 'Two people trapped near the stairs, one unconscious, need a stretcher'), ctx(code))).status, 202);
  await settle();
  let f = await feed();
  assert.equal(f.transmissions[0].transcriptBy, 'listener');
  assert.equal(f.transmissions[0].stage, 'done');
  assert.equal(f.transmissions[0].source, 'Medical, Radio 2');
  assert.equal(op.reports.length, 1);

  // sending the same clip again does not file it twice
  await POST(clip('a', 'Two people trapped near the stairs, one unconscious, need a stretcher'), ctx(code));
  await settle();
  assert.equal(op.reports.length, 1);

  // radio has no GPS: a different report is not taken for a duplicate of the first
  await POST(clip('b', 'Fire on the roof, send a fire crew, four people stuck'), ctx(code));
  await settle();
  assert.equal(op.reports.length, 2);
  assert.ok(op.incidents.every((i) => !i.dupOf), 'neither is hidden as a duplicate');

  // a team is never sent to made-up coordinates
  const unknown = op.incidents.find((i) => !i.located && !i.fields.landmark)!;
  assert.ok(dispatch(op, unknown.id, op.units[0].id));
  assert.match(op.dispatches.at(-1)!.instruction, /location not given/);
  assert.doesNotMatch(op.dispatches.at(-1)!.instruction, /\d+\.\d{4}/);

  // chatter lands in the channel, not as an incident
  await POST(clip('c', 'Hello, mic testing one two three'), ctx(code));
  await settle();
  assert.equal(op.reports.length, 2);
  assert.ok(op.messages.some((m) => m.text.startsWith('Hello, mic testing')));

  // a web page is not audio
  assert.equal((await POST(new Request(url, { method: 'POST', headers: { 'content-type': 'text/html' }, body: '<script>1</script>' }), ctx(code))).status, 415);
  assert.equal((await POST(clip('d', 'x', 'en', 'text/html'), ctx(code))).status, 415);

  // an operation that does not exist
  assert.equal((await POST(clip('e', 'x'), ctx('NOPE'))).status, 404);
  assert.equal((await GET(new Request(url), ctx('NOPE'))).status, 404);

  // who is talking now
  assert.equal(f.listener, null);
  const put = (body: unknown, c = code) => PUT(new Request(url, { method: 'PUT', body: JSON.stringify(body) }), ctx(c));
  assert.equal((await put({ channels: [{ name: 'Medical', freqMhz: 462.125, talking: true, radio: 'Harshal', words: 'we need' }, null] })).status, 200);
  f = await feed();
  assert.deepEqual(f.listener.channels[0], { name: 'Medical', freqMhz: 462.125, talking: true, radio: 'Harshal', words: 'we need' });
  assert.equal((await put({}, 'NOPE')).status, 404);

  // the hospital is not called again and again
  process.env.FO_MCP_URL = 'http://127.0.0.1:9';
  process.env.FO_DEMO_HOSPITAL = 'test';
  const call = () => callHospital(new Request(url, { method: 'POST', body: JSON.stringify({ approved: true, brief: 'x' }) }));
  assert.equal((await call()).status, 502);
  assert.equal((await call()).status, 429);

  console.log('radio: all passed');
}
main().catch((e) => { console.error(e); process.exit(1); });
