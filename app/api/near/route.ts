import { nearby } from '@/lib/store';

export const dynamic = 'force-dynamic';

/** Which rescue operations cover this position? The position travels in the
 *  request body, not the URL, so it does not end up in logs or history. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { lat?: number; lng?: number } | null;
  if (!Number.isFinite(body?.lat) || !Number.isFinite(body?.lng)) return Response.json([], { status: 400 });
  return Response.json(await nearby({ lat: body!.lat!, lng: body!.lng! }));
}
