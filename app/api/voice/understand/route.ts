import { understand } from '@/lib/mind';
import { englishOf } from '@/lib/sarvam';

/** What was said -> rescue fields. Uses OpenAI when a key is set, the keyword rules otherwise.
 *  Always answers; `source` says which one produced the result. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { text?: string } | null;
  const text = body?.text?.trim();
  if (!text) return Response.json({ error: 'no text' }, { status: 400 });
  return Response.json(await understand(text, undefined, await englishOf(text)));
}
