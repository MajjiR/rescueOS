'use client';
import { useState } from 'react';

export default function LoginForm() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) });
    if (r.ok) { window.location.href = '/console'; return; }
    setError((await r.json().catch(() => ({}))).error ?? 'Could not sign in.');
    setBusy(false);
  };

  return (
    <form className="au-box" onSubmit={submit}>
      <h1>Sign in to VoiceLinkOS</h1>
      <p className="au-sub">Use your work email. You will land in the console.</p>
      <label htmlFor="email">Email</label>
      <input id="email" type="email" autoComplete="email" autoFocus required placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      {error && <p className="au-err">{error}</p>}
      <button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Continue with email'}</button>
      <p className="au-note">Demo mode: any email signs in directly, with no password or code.</p>
      <p className="au-legal">By continuing you agree that this is a prototype. Nothing here contacts real emergency services.</p>
    </form>
  );
}
