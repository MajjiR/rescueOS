import { ack, dispatch, keepSeparate, loadDemo, merge, reset } from '@/lib/store';
import type { AckStatus } from '@/lib/types';

type Action =
  | { type: 'demo' }
  | { type: 'reset' }
  | { type: 'merge'; incidentId: string }
  | { type: 'separate'; incidentId: string }
  | { type: 'dispatch'; incidentId: string; teamId: string }
  | { type: 'ack'; dispatchId: string; status: AckStatus };

const ACKS = ['received', 'on the way', 'reached', 'done'];

export async function POST(req: Request) {
  const a = (await req.json().catch(() => null)) as Action | null;
  let ok = false;
  switch (a?.type) {
    case 'demo':
      loadDemo();
      ok = true;
      break;
    case 'reset':
      reset();
      ok = true;
      break;
    case 'merge':
      ok = merge(a.incidentId);
      break;
    case 'separate':
      ok = keepSeparate(a.incidentId);
      break;
    case 'dispatch':
      ok = dispatch(a.incidentId, a.teamId);
      break;
    case 'ack':
      ok = ACKS.includes(a.status) && ack(a.dispatchId, a.status);
      break;
  }
  return Response.json({ ok }, { status: ok ? 200 : 400 });
}
