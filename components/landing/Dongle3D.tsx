'use client';
// A 3D dongle built from CSS boxes (no 3D library). Scrolling through the section turns it,
// opens it up to show the radio chip, closes it again and sends out signal rings.
import { useEffect, useRef, useState, type ReactNode } from 'react';

function Box({ w, h, d, cls, at, top, front }: { w: number; h: number; d: number; cls: string; at: string; top?: ReactNode; front?: ReactNode }) {
  const f = (fw: number, fh: number, t: string, c: string, kids?: ReactNode) => (
    <div className={`b3-f ${c}`} style={{ width: fw, height: fh, marginLeft: -fw / 2, marginTop: -fh / 2, transform: t }}>{kids}</div>
  );
  return (
    <div className={`b3 ${cls}`} style={{ transform: at }}>
      {f(w, h, `translateZ(${d / 2}px)`, 'fr', front)}
      {f(w, h, `rotateY(180deg) translateZ(${d / 2}px)`, 'bk')}
      {f(d, h, `rotateY(90deg) translateZ(${w / 2}px)`, 'sd')}
      {f(d, h, `rotateY(-90deg) translateZ(${w / 2}px)`, 'sd')}
      {f(w, d, `rotateX(90deg) translateZ(${h / 2}px)`, 'tp', top)}
      {f(w, d, `rotateX(-90deg) translateZ(${h / 2}px)`, 'bt')}
    </div>
  );
}

const STAGES = [
  { k: 'The module', t: 'One small dongle.', d: 'A radio module with a short screw-on antenna. It plugs into any laptop or small PC by USB.' },
  { k: 'Inside', t: 'A chip that tunes any frequency.', d: 'A software-defined radio chip listens on the frequencies walkie-talkies use, so it hears the radios your teams already carry.' },
  { k: 'At once', t: '100 radios. 16 channels.', d: 'It follows 16 channels together and picks up to 100 radios in range. Nothing on the radios changes.' },
  { k: 'Wireless', t: 'Plug it in. That is the setup.', d: 'No base station, no cables to the radios, no new handsets. Everything it hears goes to the group dashboard.' },
];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export default function Dongle3D() {
  const ref = useRef<HTMLElement>(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setP(0.3); return; }
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = ref.current; if (!el) return;
        const r = el.getBoundingClientRect();
        setP(clamp(-r.top / (r.height - window.innerHeight)));
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, []);

  // opens between 22% and 38% of the section, stays open until 50%, closed again by 64%
  const e = ease(clamp((p - 0.22) / 0.16)) * (1 - ease(clamp((p - 0.5) / 0.14)));
  const rx = -22 - 8 * Math.sin(p * Math.PI);
  const ry = -32 + ease(clamp(p / 0.8)) * 360;
  const stage = Math.min(STAGES.length - 1, Math.floor(p * STAGES.length * 0.999));
  const waves = clamp((p - 0.72) / 0.08);
  const s = STAGES[stage];

  return (
    <section ref={ref} className="d3" id="module" aria-label="The VoiceLink OS radio module">
      <div className="d3-stick">
        <div className="d3-copy">
          <div key={stage} className="d3-txt">
            <p className="lp-kicker">{s.k}</p>
            <h2>{s.t}</h2>
            <p>{s.d}</p>
          </div>
          <div className="d3-steps">{STAGES.map((x, i) => <span key={x.k} className={i <= stage ? 'on' : ''}><i />{x.k}</span>)}</div>
        </div>

        <div className="d3-view">
          <div className="d3-glow" style={{ opacity: 0.35 + e * 0.65 }} />
          <div className="d3-waves" style={{ opacity: waves }}><i /><i /><i /></div>
          <div className="d3-obj" style={{ transform: `rotateX(${rx}deg) rotateY(${ry}deg)` }}>
            <Box cls="d3-shell" w={300} h={20} d={104} at={`translate3d(0, ${12 + e * 56}px, 0)`} />
            <Box cls="d3-pcb" w={276} h={4} d={92} at={`translate3d(0, ${-1 - e * 8}px, 0)`}
              top={<div className="d3-traces"><i /><i /><i /><i /><i /></div>} />
            <Box cls="d3-chip" w={62} h={10} d={62} at={`translate3d(16px, ${-8 - e * 30}px, 0)`} top={<span>SDR</span>} />
            <Box cls="d3-chip d3-chip2" w={34} h={8} d={28} at={`translate3d(-74px, ${-7 - e * 20}px, 18px)`} />
            <Box cls="d3-shell d3-lid" w={300} h={16} d={104} at={`translate3d(0, ${-12 - e * 120}px, 0)`}
              top={<div className="d3-brand"><b>VoiceLink OS</b><small>SDR · 16 CH</small><i /></div>} />
            <Box cls="d3-usb" w={56} h={20} d={50} at={`translate3d(${-178 - e * 44}px, 0, 0)`} />
            <Box cls="d3-sma" w={22} h={22} d={22} at={`translate3d(${161 + e * 40}px, 0, 0)`} />
            <Box cls="d3-ant" w={12} h={150} d={12} at={`translate3d(${176 + e * 64}px, ${-80 - e * 30}px, 0) rotateZ(10deg)`} />
          </div>
          <div className="d3-shadow" style={{ transform: `translateX(-50%) scale(${1 - e * 0.3})`, opacity: 0.55 - e * 0.25 }} />
          <div className="d3-tags" style={{ opacity: clamp(e * 1.4 - 0.3) }}>
            <span style={{ top: '16%', left: '42%' }}>Shell</span>
            <span style={{ top: '40%', left: '60%' }}>Radio chip</span>
            <span style={{ top: '20%', left: '78%' }}>Antenna</span>
            <span style={{ top: '62%', left: '16%' }}>USB</span>
          </div>
        </div>
      </div>
    </section>
  );
}
