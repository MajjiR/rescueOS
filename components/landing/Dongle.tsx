// The VoiceLink OS radio module: a USB dongle with a small screw-on antenna. Drawn for VoiceLink OS.
export function Dongle({ live = true, size = 1 }: { live?: boolean; size?: number }) {
  return (
    <svg className="dg" width={260 * size} height={120 * size} viewBox="0 0 260 120" role="img" aria-label="VoiceLink OS radio dongle with antenna">
      <defs>
        <linearGradient id="dg-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3a3a44" /><stop offset=".5" stopColor="#1d1d23" /><stop offset="1" stopColor="#0d0d10" /></linearGradient>
        <linearGradient id="dg-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f1f1ef" /><stop offset=".5" stopColor="#b9b9b5" /><stop offset="1" stopColor="#8d8d89" /></linearGradient>
        <linearGradient id="dg-ant" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#5a5a66" /><stop offset=".45" stopColor="#2a2a31" /><stop offset="1" stopColor="#111114" /></linearGradient>
        <linearGradient id="dg-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6d58a" /><stop offset="1" stopColor="#b8892e" /></linearGradient>
      </defs>
      {/* USB plug */}
      <rect x="6" y="62" width="40" height="28" rx="3" fill="url(#dg-metal)" />
      <rect x="14" y="70" width="8" height="6" rx="1" fill="#55554f" /><rect x="30" y="70" width="8" height="6" rx="1" fill="#55554f" />
      {/* body */}
      <rect x="40" y="52" width="150" height="48" rx="14" fill="url(#dg-body)" />
      <rect x="44" y="55" width="142" height="10" rx="5" fill="#fff" opacity=".08" />
      <text x="62" y="82" fill="#e9e9ee" fontSize="13" fontWeight="600" letterSpacing=".5" fontFamily="Inter, system-ui, sans-serif">VoiceLink OS</text>
      <text x="62" y="93" fill="#8b8b96" fontSize="7" letterSpacing="1.4" fontFamily="ui-monospace, monospace">SDR · 16 CH</text>
      <circle className={live ? 'dg-led' : ''} cx="170" cy="76" r="4" fill="#22c55e" />
      {/* SMA connector + antenna */}
      <rect x="188" y="66" width="12" height="20" rx="2" fill="url(#dg-gold)" />
      <rect x="198" y="70" width="10" height="12" rx="2" fill="#2a2a31" />
      <g className="dg-ant">
        <rect x="202" y="8" width="8" height="64" rx="4" fill="url(#dg-ant)" stroke="#6b6b78" strokeWidth=".6" transform="rotate(14 206 72)" />
        <circle cx="221" cy="11" r="5" fill="#2a2a31" stroke="#6b6b78" strokeWidth=".6" />
      </g>
    </svg>
  );
}
