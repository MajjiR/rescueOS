'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { extract, isReport } from './extract';
import { setSarvam } from './speech';
import type { Fields, Snapshot } from './types';

export async function postOp(code: string, action: Record<string, unknown>): Promise<Snapshot | null> {
  const res = await fetch(`/api/ops/${code}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(action),
  });
  if (res.status >= 500) throw new Error(String(res.status));
  const body = await res.json().catch(() => null);
  return body?.snap ?? null;
}

/** Poll one operation. `beat` (phones) reports who and where this device is with each poll.
 *  `status`: 'missing' when the code does not exist, 'offline' when the server is unreachable. */
export function useOp(code: string | null, everyMs: number, beat?: () => Record<string, unknown>) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [status, setStatus] = useState<'loading' | 'ok' | 'missing' | 'offline'>('loading');
  const beatRef = useRef(beat);
  useEffect(() => {
    beatRef.current = beat;
  });

  const refresh = useCallback(async () => {
    if (!code) return;
    try {
      const b = beatRef.current?.();
      const res = b
        ? await fetch(`/api/ops/${code}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'presence', ...b }) })
        : await fetch(`/api/ops/${code}`, { cache: 'no-store' });
      if (res.status === 404) return setStatus('missing');
      if (!res.ok) throw new Error(String(res.status));
      const body = await res.json();
      setSnap(b ? body.snap : body);
      setStatus('ok');
    } catch {
      setStatus('offline');
    }
  }, [code]);

  useEffect(() => {
    setSnap(null);
    setStatus('loading');
    if (!code) return;
    refresh();
    const t = setInterval(refresh, everyMs);
    return () => clearInterval(t);
  }, [code, refresh, everyMs]);

  const act = useCallback(
    async (action: Record<string, unknown>) => {
      if (!code) return;
      try {
        const next = await postOp(code, action);
        if (next) setSnap(next);
      } catch {
        setStatus('offline');
      }
    },
    [code],
  );

  return { snap, status, refresh, act };
}

// ---------- voice and understanding ----------


/** Is Sarvam AI connected on the server? null while unknown. Also switches the speech path. */
export function useVoiceStatus() {
  const [sarvam, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    fetch('/api/voice', { cache: 'no-store' })
      .then((r) => r.json())
      .then((v) => {
        setSarvam(!!v.sarvam);
        setOn(!!v.sarvam);
      })
      .catch(() => setOn(false));
  }, []);
  return sarvam;
}

export type Understood = { fields: Fields; isReport: boolean; source: 'sarvam' | 'rules' };

/** Turn what was said into rescue fields. The server uses Sarvam when it has a key;
 *  with no network the keyword rules run here on the phone. */
export async function understandText(text: string): Promise<Understood> {
  try {
    const res = await fetch('/api/voice/understand', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(14_000),
    });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } catch {
    return { fields: extract(text), isReport: isReport(text), source: 'rules' };
  }
}
