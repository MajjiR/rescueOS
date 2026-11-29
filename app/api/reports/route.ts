import { addReport } from '@/lib/store';
import type { ReportInput } from '@/lib/types';

// The phone posts a report here after the spoken "yes". Safe to retry:
// the same clientId is stored once.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as ReportInput | null;
  if (!body?.clientId || typeof body.transcript !== 'string' || !body.fields) {
    return Response.json({ error: 'clientId, transcript and fields are required' }, { status: 400 });
  }
  const f = body.fields;
  const report = addReport({
    clientId: String(body.clientId),
    createdAt: Number(body.createdAt) || Date.now(),
    transcript: body.transcript,
    corrections: Array.isArray(body.corrections) ? body.corrections.map(String) : [],
    lang: body.lang === 'hi' || body.lang === 'te' ? body.lang : 'en',
    fields: {
      landmark: f.landmark ? String(f.landmark) : null,
      people: Number.isFinite(f.people) ? Number(f.people) : null,
      needs: Array.isArray(f.needs) ? f.needs : [],
      blocked: Array.isArray(f.blocked) ? f.blocked.map(String) : [],
      urgency: ['critical', 'high', 'medium', 'low'].includes(f.urgency) ? f.urgency : 'low',
    },
  });
  return Response.json({ id: report.id, incidentId: report.incidentId });
}
