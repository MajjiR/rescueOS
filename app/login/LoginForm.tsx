'use client';
import { useEffect, useRef, useState } from 'react';

// Two steps: email, then the 6-digit code sent by AWS SES.
export default function LoginForm() {
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wait, setWait] = useState(0);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => { if (wait > 0) { const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); } }, [wait]);

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true); setError('');
    const r = await fetch('/api/auth/otp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) });
    setBusy(false);
    if (!r.ok) { setError((await r.json().catch(() => ({}))).error ?? 'Could not send the code.'); return; }
    setStep('code'); setDigits(['', '', '', '', '', '']); setWait(30);
    setTimeout(() => boxes.current[0]?.focus(), 50);
  };

  const verify = async (code: string) => {
    setBusy(true); setError('');
    const r = await fetch('/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) });
    if (r.ok) { const n = new URLSearchParams(location.search).get('next'); window.location.href = n && n.startsWith('/') && !n.startsWith('//') ? n : '/console'; return; }
    setBusy(false);
    setError((await r.json().catch(() => ({}))).error ?? 'That code did not work.');
    setDigits(['', '', '', '', '', '']); boxes.current[0]?.focus();
  };

  const type = (i: number, v: string) => {
    const only = v.replace(/\D/g, '');
    if (only.length > 1) { // pasted the whole code
      const d = only.slice(0, 6).split(''); while (d.length < 6) d.push('');
      setDigits(d); if (only.length >= 6) verify(only.slice(0, 6)); return;
    }
    const d = [...digits]; d[i] = only; setDigits(d);
    if (only && i < 5) boxes.current[i + 1]?.focus();
    if (d.every(Boolean)) verify(d.join(''));
  };

  if (step === 'code') return (
    <form className="au-box" onSubmit={(e) => { e.preventDefault(); verify(digits.join('')); }}>
      <button type="button" className="au-back" onClick={() => { setStep('email'); setError(''); }}>← Change email</button>
      <h1>Check your email</h1>
      <p className="au-sub">We sent a 6-digit code to <b>{email}</b>. It expires in 10 minutes.</p>
      <div className="au-otp">
        {digits.map((d, i) => (
          <input key={i} ref={(el) => { boxes.current[i] = el; }} inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'} aria-label={`Digit ${i + 1}`}
            value={d} onChange={(e) => type(i, e.target.value)} onKeyDown={(e) => { if (e.key === 'Backspace' && !d && i > 0) boxes.current[i - 1]?.focus(); }} />
        ))}
      </div>
      {error && <p className="au-err">{error}</p>}
      <button type="submit" disabled={busy || !digits.every(Boolean)}>{busy ? 'Checking…' : 'Sign in'}</button>
      <p className="au-note">Didn’t get it? Check spam, or {wait > 0 ? <>resend in {wait}s</> : <button type="button" className="au-link" onClick={() => send()}>send a new code</button>}.</p>
    </form>
  );

  return (
    <form className="au-box" onSubmit={send}>
      <h1>Sign in to VoiceLink OS</h1>
      <p className="au-sub">Enter your work email and we will send you a sign-in code.</p>
      <label htmlFor="email">Email</label>
      <input id="email" type="email" autoComplete="email" autoFocus required placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      {error && <p className="au-err">{error}</p>}
      <button type="submit" disabled={busy}>{busy ? 'Sending code…' : 'Email me a code'}</button>
      <p className="au-legal">By continuing you agree that this is a prototype. Nothing here contacts real emergency services.</p>
    </form>
  );
}
