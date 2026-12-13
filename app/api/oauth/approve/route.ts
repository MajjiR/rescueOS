import { cookies } from 'next/headers';
import { COOKIE, readSession } from '@/lib/auth';
import { issueCode, readClient } from '@/lib/oauth';

// The consent form posts here (same-origin, needs the VoiceLink OS session cookie).
export async function POST(req: Request) {
  const f = await req.formData();
  const g = (k: string) => String(f.get(k) ?? '');
  const client = readClient(g('client_id'));
  const redirect = g('redirect_uri');
  if (!client || !client.r.includes(redirect)) return new Response('Invalid client or redirect', { status: 400 });
  const back = new URL(redirect);
  if (g('state')) back.searchParams.set('state', g('state'));
  const email = readSession((await cookies()).get(COOKIE)?.value);
  if (g('decision') !== 'allow' || !email) {
    back.searchParams.set('error', 'access_denied');
  } else {
    back.searchParams.set('code', issueCode(g('client_id'), email, redirect, g('code_challenge')));
  }
  return Response.redirect(back.toString(), 303);
}
