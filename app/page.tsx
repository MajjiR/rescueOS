// VoiceLinkOS portal: the front door to every voice-powered app (RescueOS, PoliceOS, FireOS, ...).
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { APPS } from '@/lib/os/apps';
import VoiceMark from '@/components/VoiceMark';
import LiveDemo from '@/components/landing/LiveDemo';
import Reveal from '@/components/landing/Reveal';
import Ribbon from '@/components/landing/Ribbon';
import BuyButton from './BuyButton';
import './landing.css';

export const dynamic = 'force-dynamic'; // so a demo video dropped into /public shows without a rebuild

export const metadata: Metadata = {
  title: 'VoiceLinkOS · group intelligence for teams on the radio',
  description: 'One voice platform, a dashboard for every kind of operation: rescue, police, fire, events, industry and mining.',
};

const STEPS = [
  ['Capture', 'Radio, phone or app. Speech comes in from wherever people already talk.'],
  ['Clean and transcribe', 'Noisy audio is cleaned and written down in the speaker\'s own language.'],
  ['Understand', 'Place, people, needs and urgency are pulled out into a structured record.'],
  ['A person decides', 'An officer reviews and approves. Nothing is acted on without a yes.'],
] as const;

const POINTS = [
  ['One platform', 'Every app shares the same voice pipeline, so a new one is mostly a new dashboard.'],
  ['Built for noisy audio', 'Made for walkie-talkies and bad networks, not studio microphones.'],
  ['Many languages', 'Telugu, Hindi and English today, with an English line for the reader.'],
  ['Human in the loop', 'Dispatch, escalation and calls always wait for an approval.'],
  ['Always auditable', 'Raw audio, cleaned audio, transcript and decision are kept side by side.'],
  ['A small SDK', 'Send audio in, get structured events out, from any app you build.'],
] as const;

const AGENT_LOGOS: [string, string | null][] = [
  ['Claude', 'claude'], ['ChatGPT', null], ['Gemini', 'googlegemini'], ['Grok', 'x'], ['Cursor', 'cursor'], ['Perplexity', 'perplexity'],
  ['Mistral', 'mistralai'], ['Llama', 'meta'], ['Ollama', 'ollama'], ['Hugging Face', 'huggingface'], ['LangChain', 'langchain'], ['Anthropic', 'anthropic'],
];
const CHANNEL_LOGOS: [string, string | null][] = [
  ['Walkie-talkie', null], ['Phone call', null], ['WhatsApp', 'whatsapp'], ['Telegram', 'telegram'], ['Raspberry Pi', 'raspberrypi'], ['Web and mobile', null],
  ['Python', 'python'], ['TypeScript', 'typescript'], ['Next.js', 'nextdotjs'], ['Vercel', 'vercel'], ['Docker', 'docker'], ['Google Cloud', 'googlecloud'],
];

function Logo({ name, icon }: { name: string; icon: string | null }) {
  return (
    <span className="lp-logo-i">
      {icon ? <img src={`/logos/${icon}.svg`} alt="" width={20} height={20} /> : <i>{name[0]}</i>}
      {name}
    </span>
  );
}

/** The demo video: an embed URL, else /public/demo.mp4, else a placeholder. */
function DemoVideo() {
  const embed = process.env.NEXT_PUBLIC_DEMO_VIDEO_URL?.trim();
  const hasFile = existsSync(path.join(process.cwd(), 'public', 'demo.mp4'));
  if (embed) return <iframe className="lp-video" src={embed} title="VoiceLinkOS demo" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />;
  if (hasFile) return <video className="lp-video" src="/demo.mp4" poster="/demo-poster.jpg" controls playsInline preload="metadata" />;
  return (
    <div className="lp-video lp-video-empty">
      <span className="lp-play"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></span>
      <b>Demo video</b>
      <small>A radio call to a dispatched unit, in two minutes</small>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="lp">
      <header className="lp-head">
        <div className="lp-head-in">
          <a className="lp-logo" href="/"><VoiceMark size={22} />VoiceLinkOS</a>
          <nav>
            <a href="#apps">Apps</a>
            <a href="#demo">Demo</a>
            <a href="#how">How it works</a>
            <a href="#build">Build</a>
            <a href="#pricing">Pricing</a>
          </nav>
          <div className="lp-head-cta">
            <a className="lp-pill" href="/login">Sign in</a>
            <a className="lp-pill dark" href="/login">Get started</a>
          </div>
        </div>
      </header>

      <main>
        <section className="lp-hero">
          <VoiceMark size={100} variant="intro" className="lp-hero-mark" />
          <p className="lp-eyebrow">Group intelligence for every team on a radio</p>
          <h1 className="lp-h1"><span>Voice in.</span> <em>Operations out.</em></h1>
          <p className="lp-sub">
            VoiceLinkOS listens to the walkie-talkies and phones your team already uses, and turns what people say into one
            live dashboard of what needs doing, what is in hand and what is resolved.
          </p>
          <div className="lp-cta">
            <a className="lp-pill dark lg" href="/rescue">Open the command centre</a>
            <a className="lp-pill lg" href="/m">Join by phone</a>
          </div>
          <Ribbon />
        </section>

        <section className="lp-logos lp-dark" aria-label="Works with">
          <p>Works with the agents and channels you already use</p>
          <div className="lp-marquee"><div>{[...AGENT_LOGOS, ...AGENT_LOGOS].map(([n, i], k) => <Logo key={k} name={n} icon={i} />)}</div></div>
          <div className="lp-marquee rev"><div>{[...CHANNEL_LOGOS, ...CHANNEL_LOGOS].map(([n, i], k) => <Logo key={k} name={n} icon={i} />)}</div></div>
        </section>

        <section className="lp-sec lp-live" id="live" data-rv>
          <p className="lp-kicker">Live, as it happens</p>
          <h2 className="lp-h2">From a crackling radio <em>to a decision</em></h2>
          <LiveDemo />
        </section>

        <section className="lp-sec" id="apps" data-rv>
          <h2>Apps on VoiceLinkOS</h2>
          <div className="lp-apps">
            {APPS.map((a) => (
              <a key={a.slug} href={a.href} data-rv className="lp-app" style={{ ['--ac' as string]: a.accent }}>
                <span className="lp-tile">{a.name[0]}</span>
                <h3>{a.name}<em>{a.status === 'live' ? 'Live' : 'Prototype'}</em></h3>
                <p>{a.blurb}</p>
              </a>
            ))}
          </div>
        </section>

        <section className="lp-sec" id="demo" data-rv>
          <h2>See it in action</h2>
          <DemoVideo />
        </section>

        <section className="lp-sec" id="how" data-rv>
          <h2>How it works</h2>
          <ol className="lp-steps">
            {STEPS.map(([t, d], i) => (
              <li key={t}><span>{i + 1}</span><h3>{t}</h3><p>{d}</p></li>
            ))}
          </ol>
        </section>

        <section className="lp-sec" id="platform" data-rv>
          <h2>The platform underneath</h2>
          <div className="lp-points">
            {POINTS.map(([t, d]) => (
              <div key={t}><h3>{t}</h3><p>{d}</p></div>
            ))}
          </div>
          <p className="lp-note">Everything shown is a simulation. VoiceLinkOS and its apps are prototypes and do not contact real emergency services or anyone else.</p>
        </section>

        <section className="lp-sec" id="build" data-rv>
          <div className="lp-build">
            <div>
              <p className="lp-plan-k">Voice AI for any operation</p>
              <h2>Build your own OS</h2>
              <p className="lp-build-sub">
                Six apps are only the start. A warehouse, a hospital ward, a port, a farm: any team that talks on radios or phones
                can have its own voice-powered OS. Describe your units and your reports, and VoiceLinkOS handles the hearing, the
                understanding and the approvals.
              </p>
              <ol className="lp-build-steps">
                <li><b>Define it</b><span>Name your OS, its units and what a report looks like.</span></li>
                <li><b>Feed it voice</b><span>Radios, calls, WhatsApp voice notes or your own app via the SDK.</span></li>
                <li><b>Connect agents</b><span>Claude, ChatGPT, Gemini or Grok read it over MCP. People approve.</span></li>
              </ol>
              <a className="lp-pill dark lg" href="/login">Start building</a>
            </div>
            <div className="lp-build-code">
              <div className="lp-build-bar"><i /><i /><i /><span>warehouse-os.ts</span></div>
              <pre>{`import { VoiceLinkOS } from '@voicelinkos/sdk';

const vos = new VoiceLinkOS({ apiKey: process.env.VOICELINKOS_KEY });

// a forklift driver's radio call, from any channel
await vos.report('WH01',
  'Aisle 7, pallet fell, one worker hurt, need first aid', 'Forklift 3');

// your dashboard, or your agent, reads it back structured
const [top] = await vos.incidents('WH01');
// { priority: 'P1', place: 'Aisle 7', needs: ['first aid'] }`}</pre>
            </div>
          </div>
        </section>

        <section className="lp-sec" id="pricing" data-rv>
          <h2>Build it yourself, or let us run it</h2>
          <div className="lp-plans">
            <div className="lp-plan">
              <p className="lp-plan-k">Open source</p>
              <h3>VoiceLinkOS SDK</h3>
              <p className="lp-price">Free <small>MIT licence</small></p>
              <ul>
                <li>@voicelinkos/sdk for TypeScript and JavaScript</li>
                <li>The MCP server: list_apps, list_operations, get_incidents, file_report</li>
                <li>Self-host the pipeline and the dashboards</li>
                <li>Bring your own speech keys</li>
              </ul>
              <div className="lp-npm"><code>npm install @voicelinkos/sdk</code></div>
              <a className="lp-pill lg" href="/login">Get an API key</a>
            </div>
            <div className="lp-plan pro">
              <p className="lp-plan-k">Managed</p>
              <h3>VoiceLinkOS Cloud</h3>
              <p className="lp-price">Buy once <small>hosted for you</small></p>
              <ul>
                <li>All six agent OS apps, hosted and kept up to date</li>
                <li>Audio cleaning and Indian-language speech included</li>
                <li>Connect Claude, ChatGPT, Gemini and Grok in minutes</li>
                <li>Priority support from the team</li>
              </ul>
              <BuyButton />
              <p className="lp-plan-note">Secure checkout by Dodo Payments.</p>
            </div>
          </div>
        </section>

        <section className="lp-final" data-rv>
          <h2>See it run in two minutes.</h2>
          <p>No keys needed. Every dashboard plays a scripted scenario.</p>
          <a className="lp-pill dark lg" href="/login">Get started free</a>
        </section>
      </main>

      <Reveal />
      <footer className="lp-foot"><span className="lp-foot-brand"><VoiceMark size={16} />VoiceLinkOS</span><span>Built for the Scaler × Wispr Flow hackathon</span></footer>
    </div>
  );
}
