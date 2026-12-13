// VoiceOS portal: the front door to every voice-powered app (RescueOS, PoliceOS, FireOS, ...).
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { APPS } from '@/lib/os/apps';
import BuyButton from './BuyButton';
import './landing.css';

export const dynamic = 'force-dynamic'; // so a demo video dropped into /public shows without a rebuild

export const metadata: Metadata = {
  title: 'VoiceOS · voice in, operations out',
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
          <a className="lp-logo" href="/">VoiceOS</a>
          <nav>
            <a href="#apps">Apps</a>
            <a href="#demo">Demo</a>
            <a href="#how">How it works</a>
            <a href="#platform">Platform</a>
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
          <p className="lp-eyebrow">The voice operating system</p>
          <h1>Voice in. Operations out.</h1>
          <p className="lp-sub">
            VoiceOS turns spoken reports into structured work a person can approve. One platform, with a dashboard
            for every kind of operation.
          </p>
          <div className="lp-cta">
            <a className="lp-pill dark lg" href="#apps">Explore the apps</a>
            <a className="lp-pill lg" href="#demo">Watch the demo</a>
          </div>
        </section>

        <section className="lp-sec" id="apps">
          <h2>Apps on VoiceOS</h2>
          <div className="lp-apps">
            {APPS.map((a) => (
              <a key={a.slug} href={a.href} className="lp-app" style={{ ['--ac' as string]: a.accent }}>
                <span className="lp-tile">{a.name[0]}</span>
                <h3>{a.name}<em>{a.status === 'live' ? 'Live' : 'Prototype'}</em></h3>
                <p>{a.blurb}</p>
              </a>
            ))}
          </div>
        </section>

        <section className="lp-sec" id="demo">
          <h2>See it in action</h2>
          <DemoVideo />
        </section>

        <section className="lp-sec" id="how">
          <h2>How it works</h2>
          <ol className="lp-steps">
            {STEPS.map(([t, d], i) => (
              <li key={t}><span>{i + 1}</span><h3>{t}</h3><p>{d}</p></li>
            ))}
          </ol>
        </section>

        <section className="lp-sec" id="platform">
          <h2>The platform underneath</h2>
          <div className="lp-points">
            {POINTS.map(([t, d]) => (
              <div key={t}><h3>{t}</h3><p>{d}</p></div>
            ))}
          </div>
          <p className="lp-note">Everything shown is a simulation. VoiceOS and its apps are prototypes and do not contact real emergency services or anyone else.</p>
        </section>

        <section className="lp-sec" id="pricing">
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
              <p className="lp-plan-k">Managed</p>
              <h3>VoiceOS Cloud</h3>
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

        <section className="lp-final">
          <h2>See it run in two minutes.</h2>
          <p>No keys needed. Every dashboard plays a scripted scenario.</p>
          <a className="lp-pill dark lg" href="/login">Get started free</a>
        </section>
      </main>

      <footer className="lp-foot"><span>VoiceOS</span><span>Built for the Scaler × Wispr Flow hackathon</span></footer>
    </div>
  );
}
