'use client';
// Floating glass nav: tightens once you scroll, and a pill slides under the section in view.
import { useEffect, useRef, useState } from 'react';
import VoiceMark from '@/components/VoiceMark';
import { CONTACT } from '@/lib/demo/mode';

const LINKS = [['module', 'Module'], ['how', 'How it works'], ['intel', 'Dashboard'], ['industries', 'Use cases'], ['pricing', 'Pricing']];

export default function NavBar() {
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState('');
  const [hover, setHover] = useState('');
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  const [open, setOpen] = useState(false);
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id)), { rootMargin: '-45% 0px -50% 0px' });
    LINKS.forEach(([id]) => { const el = document.getElementById(id); if (el) io.observe(el); });
    return () => { window.removeEventListener('scroll', onScroll); io.disconnect(); };
  }, []);

  const target = hover || active;
  useEffect(() => {
    const a = nav.current?.querySelector<HTMLElement>(`a[data-id="${target}"]`);
    setPill(a ? { x: a.offsetLeft, w: a.offsetWidth } : null);
  }, [target]);

  return (
    <header className={`nv ${scrolled ? 'nv-s' : ''}`}>
      <div className="nv-in">
        <a className="nv-logo" href="/"><VoiceMark size={22} />VoiceLink OS</a>
        <nav ref={nav} onMouseLeave={() => setHover('')}>
          {pill && <span className="nv-pill" style={{ transform: `translateX(${pill.x}px)`, width: pill.w }} />}
          {LINKS.map(([id, label]) => (
            <a key={id} data-id={id} href={`#${id}`} className={active === id ? 'on' : ''} onMouseEnter={() => setHover(id)}>{label}</a>
          ))}
        </nav>
        <div className="nv-cta">
          <a className="nv-signin" href={CONTACT} target="_blank" rel="noreferrer">Contact us</a>
          <a className="nv-go" href="/demo">See the demo<span aria-hidden="true">→</span></a>
          <button type="button" className="nv-menu" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}><i /><i /></button>
        </div>
      </div>
      {open && (
        <div className="nv-drop" onClick={() => setOpen(false)}>
          {LINKS.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
          <a href={CONTACT} target="_blank" rel="noreferrer">Contact us</a>
        </div>
      )}
    </header>
  );
}
