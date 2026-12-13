// The VoiceLink OS mark: a single voice wave that swells in the middle and fades out
// at both ends. Drawn as one SVG stroke so it can animate.
// variant: "static" (header), "intro" (draws itself, then breathes), "loader" (loops).

const W = 120, H = 64, MID = H / 2;

/** One smooth wave: a gaussian envelope over a sine, sampled into a path. */
function wave(phase = 0) {
  const pts: string[] = [];
  for (let i = 0; i <= 240; i++) {
    const x = (i / 240) * W;
    const env = Math.exp(-Math.pow((x - 60) / 26, 2)); // swell in the middle
    const y = MID - env * 28 * Math.sin(((x - 60) / 120) * Math.PI * 8.5 + Math.PI / 2 + phase);
    pts.push(`${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return pts.join('');
}

export const MARK_PATH = wave();

export default function VoiceMark({ size = 28, variant = 'static', className = '', label = 'VoiceLink OS' }: { size?: number; variant?: 'static' | 'intro' | 'loader'; className?: string; label?: string }) {
  return (
    <svg className={`vm vm-${variant} ${className}`} width={size * (W / H)} height={size} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {variant !== 'static' && <path className="vm-echo" d={MARK_PATH} pathLength={1} />}
      <path className="vm-line" d={MARK_PATH} pathLength={1} stroke="currentColor" />
    </svg>
  );
}
