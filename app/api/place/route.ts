import { findArea } from '@/lib/place-search';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** A typed sentence in, places on the map out. Nothing is created here: the officer checks it first. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 300) : '';
  if (!text) return Response.json({ error: 'type where it is' }, { status: 400 });
  return Response.json(await findArea(text));
}
