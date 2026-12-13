'use client';
// Hero scene told in three clear steps, with animated people:
// 1) a field worker raises a walkie-talkie and speaks (in their own language),
// 2) the call travels to VoiceLink OS, which turns it into a structured incident,
// 3) an officer at a desk reads it and taps Approve. Illustrative, loops.
import { useEffect, useRef, useState } from 'react';
import VoiceMark from '@/components/VoiceMark';
import { Peep, Walkie } from './Peeps';

type Call = { channel: string; peep: 'peep-4' | 'peep-5' | 'peep-6' | 'peep-8' | 'peep-9'; name: string; role: string; skin: string; shirt: string; hat: string; lang: string; said: string; title: string; tags: string[]; act: string; callee: string; ask: string; reply: string; done: string };

const CALLS: Call[] = [
  { peep: 'peep-4', name: 'Aman', channel: 'CH 2', role: 'Event staff', skin: '#c68a5e', shirt: '#ef6820', hat: '#2b1d14', lang: 'Hindi', said: 'हॉल B में कोई बेहोश हो गया है, जल्दी मदद चाहिए!', title: 'Hall B · participant fainted', tags: ['P1', 'Medical', 'Ambulance'], act: 'Call Apollo Clinic for an ambulance', callee: 'Apollo Clinic', ask: 'Hi, this is VoiceLink OS for the Scaler hackathon. We need an ambulance at Hall B, one person fainted.', reply: 'Ambulance on the way, about 8 minutes.', done: 'Ambulance confirmed · ETA 8 min' },
  { peep: 'peep-8', name: 'Imran', channel: 'CH 4', role: 'Police patrol', skin: '#a8714c', shirt: '#7c3aed', hat: '#f5b400', lang: 'Telugu', said: 'సింగ్ నగర్‌లో ఆరుగురు చిక్కుకున్నారు, ఓవర్!', title: 'Singh Nagar · 6 people trapped', tags: ['P1', 'Flood', 'Needs boat'], act: 'Call Boat Crew 4 to Singh Nagar', callee: 'Boat Crew 4', ask: 'Boat Crew 4, six people are trapped on a roof in Singh Nagar. Can you go now?', reply: 'Yes, leaving now. 15 minutes.', done: 'Boat dispatched · ETA 15 min' },
  { peep: 'peep-9', name: 'Dr. Priya', channel: 'CH 7', role: 'Medic', skin: '#8d5a3b', shirt: '#1d4ed8', hat: '#ffffff', lang: 'English', said: 'Two patients here are critical, I need a hospital bed and two stretchers.', title: 'Camp B · 2 critical patients', tags: ['P1', 'Medical', '2 beds'], act: 'Call City Hospital for beds', callee: 'City Hospital', ask: 'Hi, this is VoiceLink OS. Two critical patients at Camp B need beds and stretchers. Can you take them?', reply: 'Yes, two ICU beds held. Stretchers leaving now.', done: '2 ICU beds held · stretchers sent' },
];

const AGENTS: [string, string][] = [['Claude', 'claude'], ['Gemini', 'googlegemini'], ['Grok', 'x'], ['Cursor', 'cursor'], ['Mistral', 'mistralai'], ['Llama', 'meta']];

// Natural voices from ElevenLabs, through /api/voice/speak. Off until the visitor
// asks, since browsers only allow sound after a click. Falls back to the browser's voice.
const AGENT_VOICE = 'XrExE9yKIg1WjnnlVkGX'; // Matilda: the agent
const CALLER_VOICE: Record<string, string> = { Aman: 'bIHbv24MWmeRgasZH58o', Imran: 'CwhRBWXzGAHq8TQ4Fs17', 'Dr. Priya': 'EXAVITQu4vr4xnSDxMaL' };
const BROWSER_LANG: Record<string, string> = { Hindi: 'hi-IN', Telugu: 'te-IN', English: 'en-IN' };

let current: HTMLAudioElement | null = null;
const urls = new Map<string, string>(); // a line is fetched once per visit

function stop() {
  current?.pause();
  current = null;
  if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
}

function browserSpeak(text: string, lang: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = BROWSER_LANG[lang] ?? 'en-IN';
  window.speechSynthesis.speak(u);
}

async function speak(text: string, voice: string, lang: string) {
  stop();
  try {
    const key = `${voice}:${text}`;
    let url = urls.get(key);
    if (!url) {
      const r = await fetch('/api/voice/speak', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, voice }) });
      if (!r.ok) throw new Error(String(r.status));
      url = URL.createObjectURL(await r.blob());
      urls.set(key, url);
    }
    current = new Audio(url);
    await current.play();
  } catch {
    browserSpeak(text, lang);
  }
}

const STEPS = ['Speaks on radio', 'Understood', 'Approved', 'Call confirmed'];

export default function RadioScene() {
  const [n, setN] = useState(0);
  const [step, setStep] = useState(0); // 0 talk, 1 understand, 2 approve, 3 calling, 4 confirmed
  const c = CALLS[n];
  const [voice, setVoice] = useState(false);
  const voiceRef = useRef(false);
  voiceRef.current = voice;

  // speak each stage as it starts: the caller, then the agent's call and the reply
  // speak each stage as it starts: the caller, then the agent's call and the reply
  useEffect(() => {
    if (!voiceRef.current) return;
    stop();
    if (step === 0) speak(c.said, CALLER_VOICE[c.name] ?? AGENT_VOICE, c.lang);
    if (step === 3) speak(c.ask, AGENT_VOICE, 'English');
    if (step === 4) speak(c.reply, AGENT_VOICE, 'English');
  }, [step, n, c]);

  useEffect(() => {
    if (!voice) stop();
  }, [voice]);

  useEffect(() => {
    const d = [2800, 1800, 1600, 3800, 2200][step];
    const t = setTimeout(() => {
      if (step < 4) setStep(step + 1);
      else { setStep(0); setN((n + 1) % CALLS.length); }
    }, d);
    return () => clearTimeout(t);
  }, [step, n]);

  return (
    <div className="rs2">

      <div className="rs2-stage">
        <button type="button" className="rs2-voice" aria-pressed={voice} onClick={() => setVoice((v) => !v)}>
          <span aria-hidden="true">{voice ? '🔊' : '🔈'}</span> {voice ? 'Voice on' : 'Hear it'}
        </button>
        <ol className="rs2-steps">
          {STEPS.map((s, i) => <li key={s} className={i === Math.min(step, 3) ? 'on' : i < step ? 'done' : ''}><b>{i + 1}</b>{s}</li>)}
        </ol>
        {/* field crew */}
        <div className="rs2-crew">
          {CALLS.map((p, i) => {
            const talking = i === n && step === 0;
            return (
              <div key={p.name} className={`rs2-who ${talking ? 'on' : ''}`}>
                {talking && <div className="rs2-bubble"><small>{p.lang}</small>{p.said}</div>}
                <div className="rs2-person">
                  <div className={`rs2-avatar ${talking ? 'rs2-avatar-on' : ''}`}>
                    <Peep file={p.peep} />
                  </div>
                  <div className="rs2-kit">
                    <Walkie on={talking} />
                    <span className={`rs2-signal ${talking ? 'rs2-signal-on' : ''}`} aria-hidden="true"><i /><i /><i /></span>
                  </div>
                </div>
                <span className="rs2-name"><b>{p.name}</b>{p.role} · {p.channel}</span>
              </div>
            );
          })}
        </div>

        {/* signal path */}
        <div className={`rs2-path a ${step === 0 ? 'go' : ''}`}><i /><i /><i /></div>

        {/* VoiceLink OS: the MCP core, with the agents that plug into it */}
        <div className={`rs2-hub ${step === 1 || step === 3 ? 'busy' : ''}`}>
          <div className="rs2-orbit">
            {AGENTS.map(([name, icon], i) => (
              <span key={name} className="rs2-ag" style={{ ['--a' as string]: `${(i / AGENTS.length) * 360}deg` }}>
                <img src={`/logos/${icon}.svg`} alt={name} width={16} height={16} />
              </span>
            ))}
            <div className="rs2-core"><VoiceMark size={34} variant="loader" label="VoiceLink OS" /><small>MCP</small></div>
          </div>
          <span className="rs2-hub-l">VoiceLink OS agent</span>
          <span className="rs2-hub-s">{['Listening on channel 4', 'Translating · extracting · ranking', 'Waiting for approval', 'Placing the call', 'Logged to dashboard'][step]}</span>
        </div>

        <div className={`rs2-path b ${step === 1 ? 'go' : ''}`}><i /><i /><i /></div>

        {/* officer + screen */}
        <div className="rs2-desk">
          <div className={`rs2-card ${step >= 1 ? 'in' : ''} ${step === 4 ? 'rs2-ok' : ''}`} key={n}>
            <div className="rs2-win"><i /><i /><i /><span>VoiceLink OS · Needs approval</span></div>
            <div className="rs2-card-h"><span>From {c.name} · {c.lang} · just now</span><em>{c.tags[0]}</em></div>
            <b>{c.title}</b>
            <div className="rs2-tags">{c.tags.slice(1).map((t) => <span key={t}>{t}</span>)}</div>
            <button tabIndex={-1} className={step === 2 ? 'press' : step === 3 ? 'calling' : ''}>{step === 4 ? `✓ ${c.done}` : step === 3 ? `Calling ${c.callee}…` : step === 2 ? `Approve: ${c.act}` : `Approve: ${c.act}`}</button>
          </div>
          <div className={`rs2-avatar rs2-avatar-desk ${step === 2 ? 'rs2-avatar-on' : ''}`}>
            <Peep file="peep-6" />
          </div>
          <span className="rs2-name"><b>Neha</b>Organiser</span>
        </div>

        <div className={`rs2-path b ${step === 3 ? 'go' : ''}`}><i /><i /><i /></div>

        {/* the agent's phone call */}
        <div className={`rs2-callee ${step === 3 ? 'rs2-ringing' : ''} ${step === 4 ? 'rs2-ok' : ''}`}>
          {step >= 3 && (
            <div className="rs2-call" key={n}>
              <div className="rs2-call-top">
                <span className="rs2-call-av">{c.callee[0]}</span>
                <div><b>{c.callee}</b><small>{step === 3 ? <><span className="rs2-dot" /> On call · VoiceLink OS agent</> : <>✓ Call ended · logged</>}</small></div>
                <span className="rs2-eq">{Array.from({ length: 5 }, (_, k) => <i key={k} />)}</span>
              </div>
              <p className="me"><small>Agent</small>{c.ask}</p>
              <p className="them"><small>{c.callee}</small>{c.reply}</p>
            </div>
          )}
          <div className="rs2-phone">
            <span className="rs2-ringw" /><span className="rs2-ringw r2" />
            <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path fill="#fff" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" /></svg>
          </div>
          <span className="rs2-name"><b>{c.callee}</b>Called by the agent</span>
        </div>
      </div>
    </div>
  );
}
