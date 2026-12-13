import { COOKIE, sessionToken, validEmail } from '@/lib/auth';

export async function POST(req: Request) {
  const { email } = await req.json().catch(() => ({}));
  if (!validEmail(email)) return Response.json({ error: 'Enter a valid email address.' }, { status: 400 });
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return Response.json({ ok: true }, {
    headers: { 'set-cookie': `${COOKIE}=${sessionToken(email)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}${secure}` },
  });
}
