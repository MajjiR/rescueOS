// The public demo. Everything in it runs in the visitor's browser, see lib/demo/backend.ts.
import type { Metadata } from 'next';
import Demo from '@/components/demo/Demo';

export const metadata: Metadata = {
  title: 'Free demo · VoiceLink OS',
  description: 'Watch an event run by walkie-talkie, then play a hospital, a police city, a fire and more. No login.',
};

export default function Page() {
  return <Demo />;
}
