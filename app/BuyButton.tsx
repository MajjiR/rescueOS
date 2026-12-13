'use client';
import { useState } from 'react';

export default function BuyButton() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const buy = async () => {
    setBusy(true); setMsg('');
    const r = await fetch('/api/checkout', { method: 'POST' });
    const j = await r.json().catch(() => ({}));
    if (j.url) { window.location.href = j.url; return; }
    setMsg(j.error ?? 'Checkout is unavailable right now.');
    setBusy(false);
  };
  return (
    <>
      <button className="lp-pill dark lg lp-buy" onClick={buy} disabled={busy}>{busy ? 'Opening checkout…' : 'Buy VoiceLink OS Cloud'}</button>
      {msg && <p className="lp-buy-msg">{msg}</p>}
    </>
  );
}
