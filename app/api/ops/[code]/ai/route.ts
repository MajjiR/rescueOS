import { command } from '@/lib/mind';
import { carryOut, factsOf, noteAsked, withOp } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** The officer asks or tells the AI something. Answers with what it says and what was changed.
 *  `reply` is null when the AI could not be used; the page then answers by itself. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code;
  const words = ((await req.json().catch(() => null)) as { text?: unknown } | null)?.text;
  if (typeof words !== 'string' || !words.trim()) return Response.json({ error: 'no text' }, { status: 400 });
  const before = await withOp(code, (op) => {
    noteAsked(op, words.trim());
    return { facts: factsOf(op), places: op.places.map((p) => p.name) };
  });
  if (!before) return Response.json({ error: 'No operation with this code' }, { status: 404 });
  const c = await command(words.trim(), before.result.facts, before.result.places);
  if (!c) return Response.json({ reply: null, done: [], failed: [] });
  const made = (await withOp(code, (op) => carryOut(op, words.trim(), c)))?.result ?? { done: [], failed: [] };
  return Response.json({ reply: c.reply, ...made });
}
