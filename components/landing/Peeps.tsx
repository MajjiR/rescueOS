// Field workers from Open Peeps (CC0, openpeeps.com), cropped to head and chest,
// and the walkie-talkie drawn for this scene (black handset, antenna, speaker, keypad).

/** One Open Peeps figure, cropped to the top of the body. */
export function Peep({ file }: { file: 'peep-4' | 'peep-6' | 'peep-9' }) {
  return (
    <svg viewBox="0 0 240 200" width="100%" role="img" aria-hidden="true" className="peep">
      <image href={`/peeps/${file}.svg`} x="0" y="0" width="240" height="324" />
    </svg>
  );
}

/** A handheld walkie-talkie: antenna up, speaker grid, keypad. The LED lights when it is in use. */
export function Walkie({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 60 130" width="34" height="74" aria-hidden="true" className={`walkie ${on ? 'walkie-on' : ''}`}>
      <rect x="28.5" y="2" width="3" height="30" rx="1.5" fill="#1b1b1f" />
      <rect x="23" y="26" width="14" height="10" rx="2" fill="#1b1b1f" />
      <rect x="14" y="36" width="32" height="90" rx="9" fill="#1b1b1f" />
      <rect x="9" y="50" width="5" height="16" rx="2" fill="#1b1b1f" />
      <rect x="18" y="20" width="6" height="8" rx="1.5" fill="#1b1b1f" />
      <rect x="27" y="18" width="6" height="10" rx="1.5" fill="#1b1b1f" />
      <rect x="36" y="20" width="6" height="8" rx="1.5" fill="#1b1b1f" />
      <rect x="20" y="44" width="20" height="14" rx="2" fill="#f5f5f4" />
      {[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3, 4].map((c) => (
        <circle key={`${r}-${c}`} cx={22 + c * 4} cy={64 + r * 4} r="1.1" fill="#f5f5f4" />
      )))}
      {[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => (
        <rect key={`k${r}-${c}`} x={20 + c * 7} y={84 + r * 7} width="5" height="4" rx="1" fill="#f5f5f4" />
      )))}
      <circle cx="30" cy="120" r="1.8" className="walkie-led" fill={on ? '#22c55e' : '#3f3f46'} />
    </svg>
  );
}
