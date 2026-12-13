'use client';
// The radio listener (edge/) on this computer: its live spectrum, and the names of
// channels and radios. It only answers pages opened on the computer with the dongle.
import { useCallback, useEffect, useRef, useState } from 'react';

const EAR = 'http://127.0.0.1:8730';
const address = () => localStorage.getItem('ear-url') || EAR; // another port, for the demo listener

type Channel = { id: string; name: string; freq_mhz: number };
export type Ear = {
  status: { state: string; message: string };
  band: { rate: number; centreMhz: number };
  heard: string[];
  settings: { channels: Channel[]; rescue_code: string };
  radios: { id: string; name: string }[];
};
type Frame = { spectrum: string; channels: { id: string; talking: boolean; echo?: boolean }[] };

async function send(path: string, body: unknown, ms = 10_000) {
  const r = await fetch(address() + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? 'The listener refused the change');
}

/** Send the radios to this operation. False when no listener runs on this computer. */
export const listenTo = (code: string) =>
  send('/api/settings', { rescue_url: window.location.origin, rescue_code: code }, 3000).then(() => true, () => false);

/** `onSpectrum` is called about 8 times a second with one level per bin, in half dB. */
export function useEar(onSpectrum: (bins: Uint8Array) => void) {
  const [ear, setEar] = useState<Ear | null>(null);
  const [talking, setTalking] = useState(''); // channel ids, space separated
  const draw = useRef(onSpectrum);
  useEffect(() => { draw.current = onSpectrum; });

  const refresh = useCallback(async () => {
    try {
      const r = await fetch(`${address()}/api/state`, { cache: 'no-store' });
      setEar(r.ok ? await r.json() : null);
      return r.ok;
    } catch {
      setEar(null);
      return false;
    }
  }, []);

  useEffect(() => {
    let events: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout>;
    let stop = false;
    const open = async () => {
      const up = await refresh();
      if (stop) return;
      if (!up) { retry = setTimeout(open, 5000); return; }
      events = new EventSource(`${address()}/api/events`);
      events.addEventListener('frame', (e) => {
        const f = JSON.parse((e as MessageEvent).data) as Frame;
        draw.current(Uint8Array.from(atob(f.spectrum), (c) => c.charCodeAt(0)));
        setTalking(f.channels.filter((c) => c.talking && !c.echo).map((c) => c.id).join(' '));
      });
      for (const name of ['settings', 'radios', 'status']) events.addEventListener(name, () => void refresh());
      events.onerror = () => { events?.close(); setTalking(''); if (!stop) retry = setTimeout(open, 2000); };
    };
    open();
    return () => { stop = true; clearTimeout(retry); events?.close(); };
  }, [refresh]);

  const renameChannel = async (id: string, name: string) => {
    // the list is sent whole, so start from the listener's own, not from what this page last saw
    const now = (await (await fetch(`${address()}/api/state`, { cache: 'no-store' })).json()) as Ear;
    await send('/api/settings', { channels: now.settings.channels.map((c) => (c.id === id ? { ...c, name } : c)) });
    await refresh();
  };
  const renameRadio = async (id: string, name: string) => { await send('/api/radios', { id, name }); await refresh(); };
  const connect = async (code: string) => { await send('/api/settings', { rescue_url: window.location.origin, rescue_code: code }); await refresh(); };

  return { ear, talking: talking ? talking.split(' ') : [], renameChannel, renameRadio, connect };
}
