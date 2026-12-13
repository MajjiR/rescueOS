// VoiceOS portal: the front door to every voice-powered app (RescueOS, PoliceOS, FireOS, ...).
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { APPS } from '@/lib/os/apps';
import VoiceMark from '@/components/VoiceMark';
import Reveal from '@/components/landing/Reveal';
import Ribbon from '@/components/landing/Ribbon';
import RadioScene from '@/components/landing/RadioScene';
import ModuleScene from '@/components/landing/ModuleScene';
import { Dongle } from '@/components/landing/Dongle';
import GroupIntel from '@/components/landing/GroupIntel';
import '@/components/landing/module.css';
import NavBar from '@/components/landing/NavBar';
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
  ['Oil rigs', 'Deck, drilling and gas alerts from every radio on the rig, logged and sorted the moment they are said.', 'oilrig'],
  ['Crowd control', 'Stewards and police at every gate on one screen. Crowding and lost people reach the right team fast.', 'crowd'],
  ['Disaster response', 'Floods, collapses and trapped people. Ambulances, boats and shelters are called from the field.', 'rescue'],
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

const SETUP_ICONS = ['usb', 'wave', 'brain', 'approve'];
const SETUP = [
  ['Plug in the module', 'Connect the dongle to a laptop or small PC by USB. Screw on the antenna.'],
  ['It hears every radio', 'Up to 100 walkie-talkies in range, across 16 channels at the same time. Crews talk as usual.'],
  ['Group intelligence', 'Every call is transcribed, translated and turned into a live picture of teams, needs and tasks.'],
  ['Approve and dispatch', 'The dashboard suggests the next step. A person approves, and the agent dispatches or calls.'],
] as const;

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
      <NavBar />

      <main>
        <section className="lp-hero mh">
          <div className="mh-grid">
            <div className="mh-copy">
              <p className="lp-eyebrow">The VoiceOS radio module</p>
              <h1 className="lp-h1"><span>Plug in one dongle.</span> <em>Hear every radio.</em></h1>
              <p className="lp-sub">
                A small radio module with its own antenna. It listens to the walkie-talkies your teams already use, up to
                100 radios across 16 channels at once, and turns the talk into one live dashboard for the whole operation.
              </p>
              <div className="lp-cta mh-cta">
                <a className="lp-pill dark lg" href="/login">Get the module</a>
                <a className="lp-pill lg" href="#intel">See the dashboard</a>
              </div>
              <ul className="mh-facts">
                <li><b>100</b><span>radios at once</span></li>
                <li><b>16</b><span>channels together</span></li>
                <li><b>0</b><span>extra hardware</span></li>
              </ul>
            </div>
            <ModuleScene />
          </div>
        </section>

        <section className="lp-sec mk" id="module" data-rv>
          <div className="mk-grid">
            <div className="mk-art"><Dongle size={1.5} /><div className="mk-ring" aria-hidden="true"><i /><i /><i /></div></div>
            <div>
              <p className="lp-kicker">The hardware</p>
              <h2>One small module. Every walkie-talkie in range.</h2>
              <p className="mk-sub">Inside is a software-defined radio chip that can tune the frequencies walkie-talkies use. Your crews keep talking the way they always have. The module listens, hands free, and sends what it hears to VoiceOS.</p>
              <ul className="mk-list">
                <li><b>Works with the radios you own</b><span>No new handsets, no changes to the radios, no cables to them.</span></li>
                <li><b>Wireless</b><span>It picks the radios up over the air, like another radio on the channel.</span></li>
                <li><b>Just USB</b><span>Plug it into a laptop or a small PC at the control room. That is the setup.</span></li>
              </ul>
            </div>
          </div>
        </section>

        <section className="lp-sec" id="how" data-rv>
          <p className="lp-kicker">From the field to a decision</p>
          <h2>How it works</h2>
          <ol className="lx-flow">
            {SETUP.map(([t, d], i) => (
              <li key={t}>
                <div className="lx-flow-top">
                  <span className="lx-flow-ic"><IndustryIcon kind={SETUP_ICONS[i]} /></span>
                  <b>0{i + 1}</b>
                </div>
                <h3>{t}</h3>
                <p>{d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="lp-sec" id="intel" data-rv>
          <p className="lp-kicker">Group intelligence</p>
          <h2>Every radio, on one screen</h2>
          <p className="mk-sub mk-sub-c">Each call is written down, translated and sorted by urgency. Teams, open tasks and dispatches update live, and a person approves every action.</p>
          <GroupIntel />
        </section>

        <section className="lp-sec" id="scene" data-rv>
          <p className="lp-kicker">A call, start to finish</p>
          <h2>From a walkie-talkie to a dispatch</h2>
          <RadioScene />
        </section>

        <section className="lp-sec" id="industries" data-rv>
          <p className="lp-kicker">Use cases</p>
          <h2>Wherever teams talk on walkie-talkies</h2>
          <IndustryCarousel items={INDUSTRIES} />
        </section>

        <section className="lp-logos lp-dark" aria-label="Works with">
          <p>Works with the agents and channels you already use</p>
          <div className="lp-marquee"><div>{[...AGENT_LOGOS, ...AGENT_LOGOS].map(([n, i], k) => <Logo key={k} name={n} icon={i} />)}</div></div>
          <div className="lp-marquee rev"><div>{[...CHANNEL_LOGOS, ...CHANNEL_LOGOS].map(([n, i], k) => <Logo key={k} name={n} icon={i} />)}</div></div>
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

        <section className="lp-sec" id="demo" data-rv>
          <p className="lp-kicker">Two-minute walkthrough</p>
          <h2>See it in action</h2>
          <DemoVideo />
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
