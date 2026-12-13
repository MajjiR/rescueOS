// VoiceLink OS portal: the front door to every voice-powered app (RescueOS, PoliceOS, FireOS, ...).
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { APPS } from '@/lib/os/apps';
import VoiceMark from '@/components/VoiceMark';
import Reveal from '@/components/landing/Reveal';
import Ribbon from '@/components/landing/Ribbon';
import RadioScene from '@/components/landing/RadioScene';
import ModuleScene from '@/components/landing/ModuleScene';
import Dongle3D from '@/components/landing/Dongle3D';
import GroupIntel from '@/components/landing/GroupIntel';
import '@/components/landing/module.css';
import NavBar from '@/components/landing/NavBar';
import IndustryCarousel from '@/components/landing/IndustryCarousel';
import { IndustryIcon } from '@/components/landing/IndustryIcon';
import { Icon } from '@/components/console/Icons';
import '@/components/landing/radio-scene.css';
import { CONTACT } from '@/lib/demo/mode';
import './landing.css';

export const dynamic = 'force-dynamic'; // so a demo video dropped into /public shows without a rebuild

export const metadata: Metadata = {
  title: 'VoiceLink OS · group intelligence for teams on the radio',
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

/** The demo video: an embed URL, else /public/demo.mp4, else the way to the guided demo. */
function DemoVideo() {
  const embed = process.env.NEXT_PUBLIC_DEMO_VIDEO_URL?.trim();
  if (embed) return <iframe className="lp-video" src={embed} title="VoiceLink OS demo" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />;
  const clips = [
    ['/pitch.mp4', '/pitch-poster.jpg', 'Kannada · Scaler staff scene'],
    ['/english.mp4', '/english-poster.jpg', 'English · Scaler crew scene'],
    ['/demo.mp4', '/demo-poster.jpg', 'Marathi · Scaler campus amphitheatre scene'],
  ].filter(([src]) => existsSync(path.join(process.cwd(), 'public', src)));
  if (clips.length) return (
    <div className="lp-videos">
      {clips.map(([src, poster, label]) => (
        <figure key={src} className="lp-vfig">
          <video className="lp-video" src={src} poster={poster} controls playsInline preload="metadata" aria-label={label} />
          <figcaption>{label}</figcaption>
        </figure>
      ))}
    </div>
  );
  return (
    <a className="lp-video lp-video-empty" href="/demo">
      <span className="lp-play"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></span>
      <b>Start the guided demo</b>
      <small>One evening at a hackathon, run over the radio</small>
    </a>
  );
}

/** The short version of docs/HARDWARE.md. */
const HARDWARE = [
  ['Connect', 'Screw the antenna cable onto the dongle. Plug the dongle straight into a laptop, not into a USB hub.'],
  ['Driver', 'Windows: run Zadig once, choose “Bulk-In, Interface 0” and install WinUSB. Raspberry Pi: install librtlsdr0.'],
  ['Antenna', 'For walkie-talkies near 446 to 470 MHz, pull both short rods out fully, about 14 cm each. Stand them upright, high up, near a window.'],
  ['Frequency', 'Start the listener, pick the preset for your handsets and press talk. Click the bright line to add the channel.'],
];

export default function Landing() {
  return (
    <div className="lp">
      <NavBar />

      <main>
        <section className="lp-hero mh">
          <div className="mh-grid">
            <div className="mh-copy">
              <p className="lp-eyebrow">The VoiceLink OS radio module</p>
              <h1 className="lp-h1"><span>Voice intelligence</span> <em>where phones can&rsquo;t be used.</em></h1>
              <a className="mh-judge" href="/demo">
                <span className="mh-play"><svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></span>
                <span><small>Hackathon judges, start here</small><b>Click to see the demo</b><small>2 minutes. No login.</small></span>
              </a>
              <p className="lp-sub">
                Plug in one dongle and hear every radio. It listens to the walkie-talkies your teams already use, up to
                100 radios across 16 channels at once, and turns the talk into one live dashboard for the whole operation.
              </p>
              <div className="lp-cta mh-cta">
                <a className="lp-pill lg" href={CONTACT} target="_blank" rel="noreferrer">Contact our team</a>
              </div>
              <ul className="mh-facts">
                <li><b>100</b><span>radios at once</span></li>
                <li><b>16</b><span>channels together</span></li>
                <li><b>0</b><span>phones needed</span></li>
              </ul>
            </div>
            <figure className="mh-photo">
              <img src="/dongle.jpg" alt="A walkie-talkie held next to the radio dongle, with the antenna stand behind it and a USB cable" />
              <figcaption>Our working module: a walkie-talkie, the antenna stand and the USB dongle</figcaption>
            </figure>
          </div>
        </section>

        <Dongle3D />

        <section className="lp-sec hw" id="setup" data-rv>
          <p className="lp-kicker">Set it up yourself</p>
          <h2>From the box to the first word</h2>
          <ol>
            {HARDWARE.map(([t, d]) => <li key={t}><b>{t}</b><p>{d}</p></li>)}
          </ol>
          <p className="hw-more">Made for the RTL-SDR Blog V3 dongle. <a href="https://github.com/MajjiR/voicelink-os/blob/main/docs/HARDWARE.md" target="_blank" rel="noreferrer">Read the full hardware guide</a></p>
        </section>

        <section className="lp-sec" id="how" data-rv>
          <p className="lp-kicker">From the field to a decision</p>
          <h2>How it works</h2>
          <div className="mh-scene"><ModuleScene /></div>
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

        <section className="lp-sec" id="demo" data-rv>
          <p className="lp-kicker">Real calls, real screen</p>
          <h2>See it in action</h2>
          <DemoVideo />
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
          <h2>Apps on VoiceLink OS</h2>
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
          <p className="lp-note">Everything shown is a simulation. VoiceLink OS and its apps are prototypes and do not contact real emergency services or anyone else.</p>
        </section>

        <section className="lp-sec" id="build" data-rv>
          <div className="lp-build">
            <div>
              <p className="lp-plan-k">Voice AI for any operation</p>
              <h2>Build your own OS</h2>
              <p className="lp-build-sub">
                Six apps are only the start. A warehouse, a hospital ward, a port, a farm: any team that talks on radios or phones
                can have its own voice-powered OS. Describe your units and your reports, and VoiceLink OS handles the hearing, the
                understanding and the approvals.
              </p>
              <ol className="lp-build-steps">
                <li><b>Define it</b><span>Name your OS, its units and what a report looks like.</span></li>
                <li><b>Feed it voice</b><span>Walkie-talkies, radios, calls, WhatsApp voice notes or your own app via the SDK.</span></li>
                <li><b>Connect agents</b><span>Claude, ChatGPT, Gemini or Grok read it over MCP. People approve.</span></li>
              </ol>
              <a className="lp-pill dark lg" href={CONTACT} target="_blank" rel="noreferrer">Build yours with us</a>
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
          <p className="lp-kicker">Pricing</p>
          <h2>Build it yourself, or let us run it</h2>
          <div className="lp-plans">
            <div className="lp-plan">
              <p className="lp-plan-k">Open source</p>
              <h3>VoiceLink OS SDK</h3>
              <p className="lp-price">Free <small>MIT licence</small></p>
              <ul>
                <li>@voicelinkos/sdk for TypeScript and JavaScript</li>
                <li>The MCP server: list_apps, list_operations, get_incidents, file_report</li>
                <li>Self-host the pipeline and the dashboards</li>
                <li>Bring your own speech keys</li>
              </ul>
              <div className="lp-npm"><code>npm install @voicelinkos/sdk</code></div>
              <a className="lp-pill lg" href="/demo">Try the free demo</a>
            </div>
            <div className="lp-plan pro">
              <span className="lx-badge">Most popular</span>
              <p className="lp-plan-k">Managed</p>
              <h3>VoiceLink OS Cloud</h3>
              <p className="lp-price">$50 <small>per month, hosted for you</small></p>
              <ul>
                <li>All six agent OS apps, hosted and kept up to date</li>
                <li>Audio cleaning and Indian-language speech included</li>
                <li>Connect Claude, ChatGPT, Gemini and Grok in minutes</li>
                <li>Priority support from the team</li>
              </ul>
              <a className="lp-pill dark lg lp-buy" href={CONTACT} target="_blank" rel="noreferrer">Contact us to install it</a>
              <p className="lp-plan-note">We set it up with your radios and your site.</p>
            </div>
          </div>
        </section>

        <section className="lp-final lx-final" data-rv>
          <div className="lx-final-bars" aria-hidden="true">
            {Array.from({ length: 64 }, (_, k) => <i key={k} style={{ ['--k' as string]: k }} />)}
          </div>
          <div className="lx-final-mark"><VoiceMark size={44} /></div>
          <h2>See it run in two minutes.</h2>
          <p>One event, step by step, in your browser. No login.</p>
          <div className="lx-final-cta">
            <a className="lp-pill lg lx-light" href="/demo">See the free demo</a>
            <a className="lp-pill lg lx-ghost" href={CONTACT} target="_blank" rel="noreferrer">Contact our team</a>
          </div>
        </section>
      </main>

      <Reveal />
      <footer className="lx-foot">
        <div className="lx-foot-in">
          <div className="lx-foot-brand">
            <span className="lp-foot-brand"><VoiceMark size={18} />VoiceLink OS</span>
            <p>Voice in, operations out. Radio and walkie-talkie calls turned into tasks a person approves.</p>
          </div>
          <div><h4>Product</h4><a href="#apps">Apps</a><a href="#industries">Industries</a><a href="#pricing">Pricing</a></div>
          <div><h4>Build</h4><a href="#build">SDK</a><a href="#how">How it works</a></div>
          <div><h4>Try it</h4><a href="/demo">Free demo</a><a href={CONTACT} target="_blank" rel="noreferrer">Contact our team</a></div>
        </div>
        <div className="lx-foot-base"><span>© 2026 VoiceLink OS</span><span>Built for the Scaler × Wispr Flow hackathon</span></div>
      </footer>
    </div>
  );
}
