import { validEmail } from '@/lib/auth';
import { CHALLENGE, newChallenge, sendCode, sesConfigured } from '@/lib/otp';

// Step 1 of sign-in: email a 6-digit code through AWS SES.
export async function POST(req: Request) {
  const { email } = await req.json().catch(() => ({}));
  if (!validEmail(email)) return Response.json({ error: 'Enter a valid email address.' }, { status: 400 });
  if (!sesConfigured()) return Response.json({ error: 'Email sign-in is not configured on this server.' }, { status: 503 });
  const { code, token } = newChallenge(email);
  try {
    await sendCode(email, code);
  } catch (e) {
    console.error('SES send failed:', (e as Error).name, (e as Error).message);
    return Response.json({ error: 'We could not send the code. Try again in a moment.' }, { status: 502 });
  }
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return Response.json({ ok: true }, { headers: { 'set-cookie': `${CHALLENGE}=${token}; Path=/api/auth; HttpOnly; SameSite=Strict; Max-Age=600${secure}` } });
}
