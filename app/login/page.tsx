import VoiceMark from '@/components/VoiceMark';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE, readSession } from '@/lib/auth';
import LoginForm from './LoginForm';
import '../auth.css';

export const metadata: Metadata = { title: 'Sign in · VoiceLink OS' };

const AGENTS = [
  ['Claude', '#d97757'], ['ChatGPT', '#10a37f'], ['Gemini', '#4c7bf4'], ['Grok', '#111111'], ['Cursor', '#6b6b6b'], ['Your agent', '#7c3aed'],
] as const;

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = (await searchParams).next;
  if (readSession((await cookies()).get(COOKIE)?.value)) redirect(next && next.startsWith('/') && !next.startsWith('//') ? next : '/console');
  return (
    <div className="au">
      <section className="au-art">
        <a className="au-logo" href="/"><VoiceMark size={22} />VoiceLink OS</a>
        <div className="au-stage">
          <div className="au-core"><VoiceMark size={34} variant="intro" /><small>MCP</small></div>
          {AGENTS.map(([n, c], i) => (
            <span key={n} className="au-orb" style={{ ['--i' as string]: i, ['--c' as string]: c }}><i />{n}</span>
          ))}
        </div>
        <div className="au-copy">
          <h2>Every agent, wired to the field.</h2>
          <p>Connect Claude, ChatGPT, Gemini or Grok to six voice-powered operations apps. People still approve every action.</p>
        </div>
      </section>
      <section className="au-form">
        <LoginForm />
      </section>
    </div>
  );
}
