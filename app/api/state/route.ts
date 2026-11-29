import { snapshot } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const proto = req.headers.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '');
  return Response.json(snapshot(req.headers.get('host'), proto));
}
