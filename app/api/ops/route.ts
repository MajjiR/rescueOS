import { createOp, listOps } from '@/lib/store';
import type { ScenarioId } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(listOps());
}

/** Start a rescue operation. Returns the code responders join with. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { scenarioId?: ScenarioId; simulate?: boolean } | null;
  const code = body?.scenarioId ? createOp(body.scenarioId, !!body.simulate) : null;
  return code ? Response.json({ code }) : Response.json({ error: 'unknown scenario' }, { status: 400 });
}
