import VoiceMark from '@/components/VoiceMark';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE, readSession } from '@/lib/auth';
import { readClient } from '@/lib/oauth';
import '../../auth.css';

export const metadata: Metadata = { title: 'Connect · VoiceLink OS' };
export const dynamic = 'force-dynamic';
const LOGOS: [RegExp, string][] = [[/claude|anthropic/i, 'claude'], [/gemini|google/i, 'googlegemini'], [/grok|xai/i, 'x'], [/cursor/i, 'cursor'], [/mistral/i, 'mistralai'], [/perplexity/i, 'perplexity']];
type SP = Promise<Record<string, string | undefined>>;

// The one-click consent screen an AI tool opens when it connects to VoiceLink OS.
export default async function Authorize({ searchParams }: { searchParams: SP }) {
  const q = await searchParams;
  const client = readClient(q.client_id);
  const valid = client && q.response_type === 'code' && q.redirect_uri && client.r.includes(q.redirect_uri) && q.code_challenge && (q.code_challenge_method ?? 'S256') === 'S256';
  const email = readSession((await cookies()).get(COOKIE)?.value);
  const here = `/oauth/authorize?${new URLSearchParams(Object.entries(q).filter(([, v]) => v != null) as [string, string][])}`;
  if (valid && !email) redirect(`/login?next=${encodeURIComponent(here)}`);

  return (
    <div className="oa">
      <div className="oa-box">
        <div className="oa-pair">
          <span className="oa-app">{(() => { const l = LOGOS.find(([r]) => r.test(client?.n ?? ''))?.[1]; return l ? <img src={`/logos/${l}.svg`} alt="" width={28} height={28} /> : (client?.n?.[0] ?? '?'); })()}</span>
          <span className="oa-link"><i /><i /><i /></span>
          <span className="oa-vos"><VoiceMark size={22} /></span>
        </div>
        {!valid ? (
          <><h1>This link is not valid</h1><p className="oa-sub">Start connecting again from your AI tool.</p></>
        ) : (
          <>
            <h1>Connect {client!.n} to VoiceLink OS</h1>
            <p className="oa-sub">Signed in as <b>{email}</b></p>
            <ul className="oa-list">
              <li>See your agent OS apps and live operations</li>
              <li>Read ranked incidents</li>
              <li>File voice reports into the queue</li>
              <li className="no">It cannot dispatch, call or approve. A person always approves.</li>
            </ul>
            <form method="post" action="/api/oauth/approve">
              {Object.entries(q).map(([k, v]) => v != null && <input key={k} type="hidden" name={k} value={v} />)}
              <button name="decision" value="allow" className="oa-allow">Allow and connect</button>
              <button name="decision" value="deny" className="oa-deny">Cancel</button>
            </form>
            <p className="oa-foot">Not you? <a href={`/api/auth/logout?next=${encodeURIComponent(here)}`}>Use another email</a></p>
          </>
        )}
      </div>
    </div>
  );
}
