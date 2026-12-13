// VoiceOS portal: the front door to every voice-powered app (RescueOS, PoliceOS, FireOS, ...).
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { APPS } from '@/lib/os/apps';
import VoiceMark from '@/components/VoiceMark';
import LiveDemo from '@/components/landing/LiveDemo';
import Reveal from '@/components/landing/Reveal';
import Ribbon from '@/components/landing/Ribbon';
import RadioScene from '@/components/landing/RadioScene';
import IndustryCarousel from '@/components/landing/IndustryCarousel';
import { IndustryIcon } from '@/components/landing/IndustryIcon';
import { Icon } from '@/components/console/Icons';
import '@/components/landing/radio-scene.css';
import BuyButton from './BuyButton';
import './landing.css';

export const dynamic = 'force-dynamic'; // so a demo video dropped into /public shows without a rebuild

export const metadata: Metadata = {
  title: 'VoiceOS · voice in, operations out',
  description: 'Walkie-talkie and radio in, structured operations out, for rescue, police, fire, events, warehouses, hospitals, mines, ports, farms and more.',
};

const APP_ICON: Record<string, string> = { rescue: 'rescue', police: 'police', fire: 'fire', events: 'event', industry: 'industry', mine: 'mine' };

const INDUSTRIES: [string, string, string][] = [
  ['Rescue and disaster', 'Floods, collapses and trapped people. Ambulances, boats and shelters are called from the field.', 'rescue'],
  ['Police', 'Patrol calls, incident logs and backup requests, with a person approving each dispatch.', 'police'],
  ['Fire', 'Fire calls, hazards and water-tanker requests from crews on the ground.', 'fire'],
  ['Hospitals', 'Bed, ICU and stretcher requests from wards and camps, placed by the agent and confirmed back.', 'hospital'],
  ['Events', 'Volunteers, medical help and lost-person calls across halls, gates and venues.', 'events'],
  ['Warehouses', 'Forklift and aisle calls: a fall, a spill, a worker hurt. Routed to the right team at once.', 'warehouse'],
  ['Mines', 'Shift check-ins, gas and roof alerts, and evacuation calls from underground radios.', 'mine'],
  ['Factories', 'Machine breakdowns, safety stops and maintenance calls from the shop floor.', 'factory'],
  ['Ports and logistics', 'Berth, crane and truck coordination with radio calls turned into tasks.', 'ports'],
  ['Farms and agriculture', 'Equipment faults, livestock and crew calls from fields with poor signal.', 'farms'],
  ['Construction', 'Site accidents, material shortages and crane calls from radio channels.', 'construction'],
  ['Security', 'Guard patrols and incident reports from radios, checked and approved by a supervisor.', 'security'],
];

const STEP_ICONS = ['mic', 'wave', 'brain', 'approve'];
const POINT_ICONS = ['layers', 'wave', 'globe', 'approve', 'audit', 'code'];

const STEPS = [
  ['Capture', 'Walkie-talkie, radio, phone or app. Speech comes in from wherever people already talk.'],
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
  if (embed) return <iframe className="lp-video" src={embed} title="VoiceOS demo" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />;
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
          <a className="lp-logo" href="/"><VoiceMark size={22} />VoiceOS</a>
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
          <VoiceMark size={64} variant="intro" className="lp-hero-mark" />
          <p className="lp-eyebrow">The voice operating system</p>
          <h1 className="lp-h1"><span>Voice in.</span> <em>Operations out.</em></h1>
          <p className="lp-sub">
            Someone on the ground speaks into a walkie-talkie or radio. VoiceOS turns it into structured work a person
            can approve. One platform, with a dashboard for every kind of operation.
          </p>
          <div className="lp-cta">
            <a className="lp-pill dark lg" href="#apps">Explore the apps</a>
            <a className="lp-pill lg" href="#demo">Watch the demo</a>
          </div>
          <RadioScene />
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
          <p className="lp-kicker">Six apps, one voice platform</p>
          <h2>Apps on VoiceOS</h2>
          <div className="lp-apps">
            {APPS.map((a) => (
              <a key={a.slug} href={a.href} data-rv className="lp-app" style={{ ['--ac' as string]: a.accent }}>
                <span className="lp-tile"><Icon name={APP_ICON[a.slug] ?? 'agent'} size={22} /></span>
                <h3>{a.name}<em>{a.status === 'live' ? 'Live' : 'Prototype'}</em></h3>
                <p>{a.blurb}</p>
              </a>
            ))}
          </div>
        </section>

        <section className="lp-sec" id="industries" data-rv>
          <p className="lp-kicker">Any team that talks on a radio</p>
          <h2>Built for every industry</h2>
          <IndustryCarousel items={INDUSTRIES} />
        </section>

        <section className="lp-sec" id="demo" data-rv>
          <p className="lp-kicker">Two-minute walkthrough</p>
          <h2>See it in action</h2>
          <DemoVideo />
        </section>

        <section className="lp-sec" id="how" data-rv>
          <p className="lp-kicker">From the field to a decision</p>
          <h2>How it works</h2>
          <ol className="lx-flow">
            {STEPS.map(([t, d], i) => (
              <li key={t} style={{ ['--i' as string]: i }}>
                <div className="lx-flow-top">
                  <span className="lx-flow-ic"><IndustryIcon kind={STEP_ICONS[i]} /></span>
                  <b>0{i + 1}</b>
                </div>
                <h3>{t}</h3>
                <p>{d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="lp-sec" id="platform" data-rv>
          <p className="lp-kicker">What sits under every app</p>
          <h2>The platform underneath</h2>
          <div className="lx-bento">
            {POINTS.map(([t, d], i) => (
              <div key={t} className={`lx-tile ${i === 0 ? 'lx-tile-dark' : ''}`}>
                <span className="lx-tile-ic"><IndustryIcon kind={POINT_ICONS[i]} /></span>
                <h3>{t}</h3>
                <p>{d}</p>
                {i === 0 && (
                  <div className="lx-bars" aria-hidden="true">
                    {Array.from({ length: 28 }, (_, k) => <i key={k} style={{ ['--k' as string]: k }} />)}
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className="lp-note">Everything shown is a simulation. VoiceOS and its apps are prototypes and do not contact real emergency services or anyone else.</p>
        </section>

        <section className="lp-sec" id="build" data-rv>
          <div className="lp-build">
            <div>
              <p className="lp-plan-k">Voice AI for any operation</p>
              <h2>Build your own OS</h2>
              <p className="lp-build-sub">
                Six apps are only the start. A warehouse, a hospital ward, a port, a farm: any team that talks on radios or phones
                can have its own voice-powered OS. Describe your units and your reports, and VoiceOS handles the hearing, the
                understanding and the approvals.
              </p>
              <ol className="lp-build-steps">
                <li><b>Define it</b><span>Name your OS, its units and what a report looks like.</span></li>
                <li><b>Feed it voice</b><span>Walkie-talkies, radios, calls, WhatsApp voice notes or your own app via the SDK.</span></li>
                <li><b>Connect agents</b><span>Claude, ChatGPT, Gemini or Grok read it over MCP. People approve.</span></li>
              </ol>
              <a className="lp-pill dark lg" href="/login">Start building</a>
            </div>
            <div className="lp-build-code">
              <div className="lp-build-bar"><i /><i /><i /><span>warehouse-os.ts</span></div>
              <pre>{`import { VoiceOS } from '@voiceos/sdk';

const vos = new VoiceOS({ apiKey: process.env.VOICEOS_KEY });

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
          <p className="lp-kicker">Pricing</p>
          <h2>Build it yourself, or let us run it</h2>
          <div className="lp-plans">
            <div className="lp-plan">
              <p className="lp-plan-k">Open source</p>
              <h3>VoiceOS SDK</h3>
              <p className="lp-price">Free <small>MIT licence</small></p>
              <ul>
                <li>@voiceos/sdk for TypeScript and JavaScript</li>
                <li>The MCP server: list_apps, list_operations, get_incidents, file_report</li>
                <li>Self-host the pipeline and the dashboards</li>
                <li>Bring your own speech keys</li>
              </ul>
              <div className="lp-npm"><code>npm install @voiceos/sdk</code></div>
              <a className="lp-pill lg" href="/login">Get an API key</a>
            </div>
            <div className="lp-plan pro">
              <span className="lx-badge">Most popular</span>
              <p className="lp-plan-k">Managed</p>
              <h3>VoiceOS Cloud</h3>
              <p className="lp-price">$50 <small>per month, hosted for you</small></p>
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

        <section className="lp-final lx-final" data-rv>
          <div className="lx-final-bars" aria-hidden="true">
            {Array.from({ length: 64 }, (_, k) => <i key={k} style={{ ['--k' as string]: k }} />)}
          </div>
          <div className="lx-final-mark"><VoiceMark size={44} /></div>
          <h2>See it run in two minutes.</h2>
          <p>No keys needed. Every dashboard plays a scripted scenario.</p>
          <div className="lx-final-cta">
            <a className="lp-pill lg lx-light" href="/login">Get started free</a>
            <a className="lp-pill lg lx-ghost" href="#demo">Watch the demo</a>
          </div>
        </section>
      </main>

      <Reveal />
      <footer className="lx-foot">
        <div className="lx-foot-in">
          <div className="lx-foot-brand">
            <span className="lp-foot-brand"><VoiceMark size={18} />VoiceOS</span>
            <p>Voice in, operations out. Radio and walkie-talkie calls turned into tasks a person approves.</p>
          </div>
          <div><h4>Product</h4><a href="#apps">Apps</a><a href="#industries">Industries</a><a href="#pricing">Pricing</a></div>
          <div><h4>Build</h4><a href="#build">SDK</a><a href="#how">How it works</a><a href="/login">Console</a></div>
          <div><h4>Try it</h4><a href="/rescue">RescueOS</a><a href="#demo">Demo</a><a href="/login">Sign in</a></div>
        </div>
        <div className="lx-foot-base"><span>© 2026 VoiceOS</span><span>Built for the Scaler × Wispr Flow hackathon</span></div>
      </footer>
    </div>
  );
}
