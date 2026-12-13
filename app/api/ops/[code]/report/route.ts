import { reportFacts } from '@/lib/report';
import { writeReport } from '@/lib/sarvam';
import { withOp } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const maxDuration = 75;

/** Everything that happened in an operation, on one page. Nothing is stored or changed. */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const facts = (await withOp((await params).code, (op) => reportFacts(op)))?.result;
  if (!facts) return Response.json({ error: 'No operation with this code' }, { status: 404 });
  return Response.json({ facts, words: await writeReport(facts) });
}
