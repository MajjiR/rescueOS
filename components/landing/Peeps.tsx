// Field workers from Open Peeps (CC0, openpeeps.com), cropped to head and chest,
// and the walkie-talkie drawn for this scene (black handset, antenna, speaker, keypad).

/** One Open Peeps figure, cropped to the top of the body. */
export function Peep({ file }: { file: 'peep-4' | 'peep-5' | 'peep-6' | 'peep-8' | 'peep-9' }) {
  return (
    <svg viewBox="0 0 240 200" width="100%" role="img" aria-hidden="true" className="peep">
      <image href={`/peeps/${file}.svg`} x="0" y="0" width="240" height="324" />
    </svg>
  );
}

/** A handheld walkie-talkie drawn for this scene: black body, two knobs, a tall antenna,
 *  an amber display, buttons and a speaker grille. The LED on the display lights while in use. */
export function Walkie({ on }: { on: boolean }) {
  const grille = [0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x="16" y={96 + i * 4.2} width="28" height="1.6" rx=".8" fill="#2b2b30" />);
  return (
    <svg viewBox="0 0 60 150" width="40" height="100" aria-hidden="true" className={`walkie ${on ? 'walkie-on' : ''}`}>
      {/* antenna */}
      <rect x="27.5" y="0" width="5" height="34" rx="2.5" fill="#111114" />
      <rect x="24" y="30" width="12" height="10" rx="3" fill="#18181c" />
      {/* knobs */}
      <rect x="10" y="30" width="14" height="10" rx="3" fill="#18181c" />
      <rect x="34" y="28" width="14" height="12" rx="3" fill="#18181c" />
      {/* body */}
      <rect x="6" y="38" width="48" height="108" rx="10" fill="#1b1b1f" />
      <rect x="6" y="38" width="48" height="108" rx="10" fill="none" stroke="#2c2c33" strokeWidth="1" />
      {/* display */}
      <rect x="12" y="46" width="36" height="28" rx="3" fill="#e8962e" />
      <rect x="12" y="46" width="36" height="28" rx="3" fill="url(#wk-glow)" />
      <text x="16" y="58" fontSize="8" fontFamily="monospace" fill="#3a2108">155.500</text>
      <text x="16" y="69" fontSize="6.5" fontFamily="monospace" fill="#3a2108">DCS  145.125</text>
      <circle cx="44" cy="50" r="1.6" className="walkie-led" fill={on ? '#22c55e' : '#5a3a14'} />
      {/* buttons */}
      <rect x="11" y="82" width="10" height="7" rx="2" fill="#2a2a30" />
      <rect x="25" y="82" width="10" height="7" rx="2" fill="#2a2a30" />
      <rect x="39" y="82" width="10" height="7" rx="2" fill="#2a2a30" />
      {grille}
      <rect x="6" y="60" width="2.5" height="14" rx="1" fill="#2c2c33" />
      <defs>
        <linearGradient id="wk-glow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".25" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
    </svg>
  );
}
