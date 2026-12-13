'use client';
// Fades and lifts elements marked data-rv into view as the page scrolls.
import { useEffect } from 'react';

export default function Reveal() {
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>('[data-rv]');
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) { els.forEach((e) => e.classList.add('rv-in')); return; }
    document.documentElement.classList.add('rv-on');
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('rv-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  return null;
}
