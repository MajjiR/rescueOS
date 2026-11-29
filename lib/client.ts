'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Snapshot } from './types';

/** Poll the server snapshot. `online` is false while the server is unreachable. */
export function useSnapshot(everyMs: number) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [online, setOnline] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      setSnap(await res.json());
      setOnline(true);
    } catch {
      setOnline(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, everyMs);
    return () => clearInterval(t);
  }, [refresh, everyMs]);

  return { snap, online, refresh };
}

export async function act(action: Record<string, unknown>) {
  const res = await fetch('/api/action', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(action),
  });
  return res.ok;
}
