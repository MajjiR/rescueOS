import { COOKIE } from '@/lib/auth';

const clear = `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

export async function POST() {
  return Response.json({ ok: true }, { headers: { 'set-cookie': clear } });
}

/** Sign out and go to sign-in, keeping where to return to (same-site paths only). */
export function GET(req: Request) {
  const next = new URL(req.url).searchParams.get('next');
  const safe = next && next.startsWith('/') && !next.startsWith('//') ? next : null;
  return new Response(null, { status: 303, headers: { 'set-cookie': clear, location: safe ? `/login?next=${encodeURIComponent(safe)}` : '/login' } });
}
