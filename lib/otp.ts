// Email one-time codes. Stateless: the code is never stored. The browser gets a
// signed challenge cookie (email + expiry + HMAC of the code); verifying recomputes
// the HMAC. 6 digits, 10 minutes, at most 5 tries per challenge.
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';

export const CHALLENGE = 'vos_otp';
const TTL = 10 * 60 * 1000;
const secret = () => process.env.AUTH_SECRET || 'dev-only-secret-change-me';
const mac = (s: string) => createHmac('sha256', secret()).update(s).digest('base64url');
const b64 = (s: string) => Buffer.from(s).toString('base64url');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function newChallenge(email: string) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const body = b64(JSON.stringify({ e: email.toLowerCase(), x: Date.now() + TTL }));
  const sig = mac(`otp:${body}:${code}`);
  return { code, token: `${body}.${sig}.0.${mac(`n:${sig}:0`)}` };
}

/** Checks a code against a challenge. Returns the email, or why it failed and the next token. */
export function checkChallenge(token: string | undefined, code: string): { email: string } | { error: string; token?: string } {
  const [body, sig, nStr, nSig] = (token ?? '').split('.');
  if (!body || !sig || !nSig || !same(nSig, mac(`n:${sig}:${nStr}`))) return { error: 'Your code expired. Send a new one.' };
  let c: { e: string; x: number };
  try { c = JSON.parse(Buffer.from(body, 'base64url').toString()); } catch { return { error: 'Send a new code.' }; }
  const n = Number(nStr);
  if (Date.now() > c.x) return { error: 'That code expired. Send a new one.' };
  if (n >= 5) return { error: 'Too many tries. Send a new code.' };
  if (/^\d{6}$/.test(code) && same(sig, mac(`otp:${body}:${code}`))) return { email: c.e };
  const m = n + 1;
  return { error: m >= 5 ? 'Too many tries. Send a new code.' : `That code is not right. ${5 - m} tries left.`, token: `${body}.${sig}.${m}.${mac(`n:${sig}:${m}`)}` };
}

export const sesConfigured = () => Boolean(process.env.SES_FROM);

export async function sendCode(to: string, code: string) {
  const region = process.env.SES_REGION || 'ap-south-1';
  const client = new SESv2Client({ region });
  const html = `<!doctype html><html><body style="margin:0;background:#f6f6f5;font-family:-apple-system,Segoe UI,Inter,Arial,sans-serif;color:#1b1b1f">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
  <table width="440" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #ececea;border-radius:20px">
  <tr><td style="padding:32px 32px 8px;font-size:20px;font-weight:650;letter-spacing:-.02em">VoiceLink OS</td></tr>
  <tr><td style="padding:8px 32px;font-size:15px;color:#4a4a52;line-height:1.6">Your sign-in code:</td></tr>
  <tr><td style="padding:8px 32px 16px"><div style="font-size:36px;font-weight:600;letter-spacing:.32em;background:#f6f6f5;border-radius:14px;padding:18px 0;text-align:center">${code}</div></td></tr>
  <tr><td style="padding:0 32px 32px;font-size:13px;color:#8a8a92;line-height:1.6">It expires in 10 minutes. If you did not try to sign in, you can ignore this email.</td></tr>
  </table></td></tr></table></body></html>`;
  await client.send(new SendEmailCommand({
    FromEmailAddress: process.env.SES_FROM,
    Destination: { ToAddresses: [to] },
    Content: { Simple: {
      Subject: { Data: `${code} is your VoiceLink OS code` },
      Body: { Text: { Data: `Your VoiceLink OS sign-in code is ${code}. It expires in 10 minutes.` }, Html: { Data: html } },
    } },
  }));
}
