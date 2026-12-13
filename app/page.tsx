// VoiceOS portal: the front door to every voice-powered app (RescueOS, PoliceOS, FireOS, ...).
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { APPS } from '@/lib/os/apps';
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
          </nav>
          <div className="lp-head-cta">
            <a className="lp-pill dark" href="/rescue">Open RescueOS</a>
            <a className="lp-pill" href="#apps">Explore apps</a>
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

        <section className="lp-final">
          <h2>See it run in two minutes.</h2>
          <p>No keys needed. Every dashboard plays a scripted scenario.</p>
          <a className="lp-pill dark lg" href="#apps">Pick an app</a>
        </section>
      </main>

      <footer className="lp-foot"><span>VoiceOS</span><span>Built for the Scaler × Wispr Flow hackathon</span></footer>
    </div>
  );
}
