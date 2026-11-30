'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Snapshot } from './types';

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
