import { cookies } from 'next/headers';
import { COOKIE, sessionToken } from '@/lib/auth';
import { CHALLENGE, checkChallenge } from '@/lib/otp';

// Step 2 of sign-in: check the code, then start the session.
export async function POST(req: Request) {
  const { code } = await req.json().catch(() => ({}));
  const r = checkChallenge((await cookies()).get(CHALLENGE)?.value, String(code ?? '').trim());
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  if ('error' in r) {
    const h = new Headers();
    if (r.token) h.append('set-cookie', `${CHALLENGE}=${r.token}; Path=/api/auth; HttpOnly; SameSite=Strict; Max-Age=600${secure}`);
    return Response.json({ error: r.error }, { status: 401, headers: h });
  }
  const h = new Headers();
  h.append('set-cookie', `${COOKIE}=${sessionToken(r.email)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}${secure}`);
  h.append('set-cookie', `${CHALLENGE}=; Path=/api/auth; Max-Age=0`);
  return Response.json({ ok: true }, { headers: h });
}
