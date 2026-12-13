import { askFo, foConfigured } from '@/lib/fo';

export const dynamic = 'force-dynamic';
export const maxDuration = 150;

// Whether Fo calls are available at all (the dashboard shows or hides the button).
export const GET = () => Response.json({ configured: foConfigured(), target: process.env.FO_DEMO_HOSPITAL ? 'demo hospital line' : null });

// The page has no login, so a person could press this over and over: one call at a time,
// then a pause. Held in memory, so it applies per server.
const PAUSE_MS = 2 * 60_000;
let busyUntil = 0;

// An officer-approved request for Fo to phone the consenting demo hospital.
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (b.approved !== true) return Response.json({ error: 'An officer must approve the call first.' }, { status: 403 });
  if (!foConfigured()) return Response.json({ error: 'Fo is not connected on this server.' }, { status: 501 });
  const line = process.env.FO_DEMO_HOSPITAL?.trim();
  if (!line) return Response.json({ error: 'No consenting demo hospital line is set (FO_DEMO_HOSPITAL).' }, { status: 501 });
  const brief = String(b.brief ?? '').slice(0, 800);
  if (!brief) return Response.json({ error: 'Nothing to tell the hospital.' }, { status: 400 });
  if (Date.now() < busyUntil) return Response.json({ error: 'A call was made just now. Wait two minutes before the next one.' }, { status: 429 });
  busyUntil = Infinity;
  try {
    const r = await askFo(
      `This is a DEMO of a disaster-response tool. Call ${line}. The person answering is a consenting hospital operator who knows this is a test. ` +
      `Tell them you are an automated assistant calling for the rescue coordination team, give this brief, ask whether they can receive patients, and report back what they say. ` +
      `Brief: ${brief}`,
    );
    return Response.json(r);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'Fo call failed' }, { status: 502 });
  } finally {
    busyUntil = Date.now() + PAUSE_MS;
  }
}
