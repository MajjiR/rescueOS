'use client';
// The radio band, live: signal strength on top, the last seconds flowing down below it.
// A walkie-talkie shows as a bright streak on its channel. Names can be changed here.
import { useRef, useState } from 'react';
import { useEar } from '@/lib/ear';
import './radio-scope.css';

const ROWS = 160; // about 20 seconds
const RANGE = 78; // half dB from just under the background to the brightest
// one hue, dark to light
const SHADES = Array.from({ length: 256 }, (_, i) => {
  const stops = [[11, 18, 32], [29, 78, 216], [125, 178, 255], [255, 255, 255]];
  const x = (i / 255) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(x));
  return stops[k].map((v, j) => Math.round(v + (stops[k + 1][j] - v) * (x - k)));
});

/** Draws one reading of the band at a time: the line, and the picture flowing down under it. */
export function useScope() {
  const line = useRef<HTMLCanvasElement>(null);
  const fall = useRef<HTMLCanvasElement>(null);
  const floor = useRef<number | null>(null); // the band's usual background
  const paint = (bins: Uint8Array) => {
    const middle = Uint8Array.from(bins).sort()[bins.length >> 1];
    floor.current = floor.current === null ? middle : floor.current * 0.95 + middle * 0.05;
    const level = (b: number) => Math.min(1, Math.max(0, (b - floor.current! + 8) / RANGE));

    const w = fall.current?.getContext('2d');
    if (w) {
      if (w.canvas.width !== bins.length) { w.canvas.width = bins.length; w.canvas.height = ROWS; }
      w.drawImage(w.canvas, 0, 1);
      const row = w.createImageData(bins.length, 1);
      bins.forEach((b, i) => row.data.set([...SHADES[Math.round(level(b) * 255)], 255], i * 4));
      w.putImageData(row, 0, 0);
    }
    const l = line.current?.getContext('2d');
    if (l) {
      const { canvas } = l, dpr = window.devicePixelRatio || 1;
      const width = Math.round(canvas.clientWidth * dpr), height = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
      l.clearRect(0, 0, width, height);
      l.beginPath();
      bins.forEach((b, i) => l.lineTo((i / (bins.length - 1)) * width, height - dpr - level(b) * (height - 2 * dpr)));
      l.strokeStyle = '#7db2ff';
      l.lineWidth = 1.5 * dpr;
      l.stroke();
    }
  };
  return { line, fall, paint };
}

/** `used`: names of the channels this operation has heard. The others are not marked. */
export default function RadioScope({ code, used }: { code: string; used: string[] }) {
  const { line, fall, paint } = useScope();
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState('');
  const { ear, talking, renameChannel, renameRadio, connect } = useEar(paint);

  if (!ear) return <p className="rs-off">The live signal shows on the computer with the USB dongle, while its listener is running.</p>;

  const { rate, centreMhz } = ear.band;
  const channels = ear.settings.channels.filter((c) => ear.heard.includes(c.id));
  const at = (mhz: number) => `${((mhz - centreMhz) / (rate / 1e6) + 0.5) * 100}%`;
  const other = ear.settings.rescue_code !== code;
  const run = (job: Promise<void>) => job.then(() => setErr(''), (e: Error) => setErr(e.message));

  return (
    <section className="rs" aria-label="Live signal">
      <div className="rs-plot">
        <canvas ref={line} className="rs-line" aria-hidden="true" />
        <canvas ref={fall} className="rs-fall" role="img" aria-label="Signal on each channel over the last 20 seconds" />
        {channels.map((c, i) => (talking.includes(c.id) || used.includes(c.name)) && (
          <i key={c.id} className={talking.includes(c.id) ? 'on' : ''} style={{ left: at(c.freq_mhz) }} title={`${c.name} · ${c.freq_mhz.toFixed(3)} MHz`}>
            <span>{/^Channel (\d+)$/.exec(c.name)?.[1] ?? i + 1}</span>
          </i>
        ))}
        {ear.status.state !== 'listening' && <p className="rs-state">{ear.status.message || 'The dongle is not listening'}</p>}
      </div>
      <div className="rs-bar">
        <span>{(centreMhz - rate / 2e6).toFixed(2)} – {(centreMhz + rate / 2e6).toFixed(2)} MHz</span>
        <button className="pbtn soft small" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit names'}</button>
      </div>
      {other && (
        <p className="rs-other">
          <span>{ear.settings.rescue_code ? <>The radios are sending to <b>{ear.settings.rescue_code}</b>.</> : 'The radios are not sending anywhere.'}</span>
          <button className="pbtn dark small" onClick={() => run(connect(code))}>Send them here</button>
        </p>
      )}
      {err && <p className="rs-err" role="alert">{err}</p>}
      {editing && (
        <div className="rs-edit">
          <h3>Radios</h3>
          {ear.radios.length === 0 && <p>A radio appears here after it has spoken once.</p>}
          <div>{ear.radios.map((r) => <Name key={r.id} name={r.name} note="Radio" save={(n) => run(renameRadio(r.id, n))} />)}</div>
          <h3>Channels</h3>
          <div>{ear.settings.channels.map((c) => <Name key={c.id} name={c.name} note={`${c.freq_mhz.toFixed(3)} MHz`} save={(n) => run(renameChannel(c.id, n))} />)}</div>
        </div>
      )}
    </section>
  );
}

/** Saved on Enter or when leaving the field. */
function Name({ name, note, save }: { name: string; note: string; save: (name: string) => Promise<void> }) {
  return (
    <label>
      <small>{note}</small>
      <input key={name} defaultValue={name} maxLength={40}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = name; e.currentTarget.blur(); } }}
        onBlur={(e) => { const next = e.target.value.trim(); if (!next) e.target.value = name; else if (next !== name) void save(next); }} />
    </label>
  );
}
