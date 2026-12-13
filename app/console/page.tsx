import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import Console from '@/components/console/Console';
import { apiKey, COOKIE, readSession } from '@/lib/auth';

export const metadata: Metadata = { title: 'Console · VoiceLink OS' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  const email = readSession((await cookies()).get(COOKIE)?.value);
  if (!email) redirect('/login');
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`;
  return <Console email={email} apiKey={apiKey(email)} origin={origin} />;
}
