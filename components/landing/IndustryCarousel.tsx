'use client';
// Industries as a carousel: arrows, dots, and it moves on by itself (pauses while the mouse is over it).
import { useEffect, useState } from 'react';
import { IndustryIcon } from './IndustryIcon';

export default function IndustryCarousel({ items }: { items: [string, string, string][] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [perView, setPerView] = useState(3);
  useEffect(() => {
    const phone = window.matchMedia('(max-width: 800px)');
    const fit = () => { setPerView(phone.matches ? 1 : 3); setI(0); };
    fit();
    phone.addEventListener('change', fit);
    return () => phone.removeEventListener('change', fit);
  }, []);
  const pages = Math.max(1, items.length - perView + 1);

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setI((v) => (v + 1) % pages), 4500);
    return () => clearInterval(t);
  }, [paused, pages]);

  const go = (d: number) => setI((v) => (v + d + pages) % pages);

  return (
    <div className="ic" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="ic-view">
        <div className="ic-track" style={{ transform: `translateX(calc(${-i} * (100% / ${perView} + 14px / ${perView})))` }}>
          {items.map(([t, d, icon], k) => (
            <div key={t} className={`ic-card ${k >= i && k < i + perView ? 'ic-in' : ''}`}>
              <span className="lp-ind-i" aria-hidden="true"><IndustryIcon kind={icon} /></span>
              <h3>{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="ic-nav">
        <button type="button" onClick={() => go(-1)} aria-label="Previous industries">‹</button>
        <div className="ic-dots">
          {Array.from({ length: pages }, (_, k) => (
            <button key={k} type="button" aria-label={`Show set ${k + 1}`} className={k === i ? 'on' : ''} onClick={() => setI(k)}>
              {k === i && <span key={`${i}-${paused}`} className={`ic-fill ${paused ? 'ic-fill-paused' : ''}`} />}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => go(1)} aria-label="Next industries">›</button>
      </div>
    </div>
  );
}
