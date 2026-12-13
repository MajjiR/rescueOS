// Hand-drawn style line-art characters (black ink on white, soft grey shading),
// built as SVG so every part can move: blink, breathe, talk, raise the radio.
// Shared class names: pp-head, pp-eye, pp-mouth, pp-arm-up, pp-arm-down.

const INK = '#1b1b1f';
const SHADE = '#e7e5e0';

/** A limb drawn as an outlined tube: a thick ink stroke with a white stroke on top. */
function Limb({ d, w = 13 }: { d: string; w?: number }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={INK} strokeWidth={w + 4} />
      <path d={d} stroke="#fff" strokeWidth={w} />
    </g>
  );
}
const Hand = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r="7" fill="#fff" stroke={INK} strokeWidth="2.2" />;

function Face({ smile = false }: { smile?: boolean }) {
  return (
    <>
      <ellipse cx="58" cy="68" rx="5" ry="7" fill="#fff" stroke={INK} strokeWidth="2.2" />
      <ellipse cx="80" cy="64" rx="22" ry="26" fill="#fff" stroke={INK} strokeWidth="2.4" />
      <path d="M62 70 C64 84 72 90 80 90 C72 86 66 80 64 70 Z" fill={SHADE} />
      <path d="M68 58 L76 57 M85 57 L93 58" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      <circle className="pp-eye" cx="72" cy="65" r="2.3" fill={INK} />
      <circle className="pp-eye" cx="89" cy="65" r="2.3" fill={INK} />
      <path d="M81 66 C84 72 84 75 80 76" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      {smile
        ? <path className="pp-mouth" d="M73 81 Q80 86 87 81" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
        : <ellipse className="pp-mouth" cx="80" cy="82" rx="5" ry="1.6" fill={INK} />}
    </>
  );
}

const Torso = ({ fill = '#fff' }: { fill?: string }) => (
  <>
    <path d="M70 86 L70 102 L90 102 L90 86" fill="#fff" stroke={INK} strokeWidth="2.2" />
    <path d="M32 220 L35 140 C37 112 50 102 66 100 L94 100 C110 102 123 112 125 140 L128 220 Z" fill={fill} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
    <path d="M40 140 C42 120 50 110 60 106 C52 120 50 170 52 220 L36 220 Z" fill={SHADE} />
  </>
);

/** The radio-at-the-mouth pose shared by everyone who talks on a walkie-talkie. */
function ArmUp() {
  return (
    <g className="pp-arm-up">
      <Limb d="M118 112 C136 128 128 104 104 94" />
      <g transform="rotate(-14 96 80)">
        <rect x="92" y="50" width="3.5" height="14" rx="1.5" fill={INK} />
        <rect x="88" y="62" width="16" height="30" rx="4" fill="#fff" stroke={INK} strokeWidth="2.2" />
        <rect x="91" y="66" width="10" height="7" rx="1.5" className="pp-led" fill={INK} />
        <path d="M91 78 H101 M91 82 H101 M91 86 H101" stroke={INK} strokeWidth="1.4" />
      </g>
      <Hand x={103} y={94} />
    </g>
  );
}
const LeftArm = () => <><Limb d="M42 112 C30 140 30 170 38 196" /><Hand x={38} y={198} /></>;

export function Police() {
  return (
    <svg className="pp" viewBox="0 0 160 220" aria-hidden="true">
      <Torso />
      <path d="M66 100 L80 116 L94 100 L88 98 L80 108 L72 98 Z" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M80 116 V220" stroke={INK} strokeWidth="1.8" />
      <rect x="52" y="128" width="18" height="16" rx="2" fill="none" stroke={INK} strokeWidth="1.8" />
      <rect x="90" y="128" width="18" height="16" rx="2" fill="none" stroke={INK} strokeWidth="1.8" />
      <path d="M99 118 l2.4 5 5.4.6-4 3.7 1.1 5.3-4.9-2.7-4.9 2.7 1.1-5.3-4-3.7 5.4-.6z" fill="#fff" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="34" y="200" width="92" height="8" fill="#fff" stroke={INK} strokeWidth="2" />
      <rect x="74" y="199" width="12" height="10" rx="1.5" fill="#fff" stroke={INK} strokeWidth="2" />
      <LeftArm />
      <g className="pp-arm-down">
        <Limb d="M118 112 C130 140 130 170 122 196" />
        <path d="M122 190 L136 214" stroke={INK} strokeWidth="9" strokeLinecap="round" />
        <rect x="104" y="160" width="12" height="22" rx="3" fill="#fff" stroke={INK} strokeWidth="2" />
        <Hand x={122} y={196} />
      </g>
      <g className="pp-head">
        <Face />
        <path d="M58 52 C54 28 108 26 104 52 Z" fill="#fff" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M54 52 Q80 60 108 52 L106 58 Q80 66 56 58 Z" fill={INK} />
        <circle cx="81" cy="40" r="5" fill="#fff" stroke={INK} strokeWidth="2" />
      </g>
      <ArmUp />
    </svg>
  );
}

export function Doctor() {
  return (
    <svg className="pp" viewBox="0 0 160 220" aria-hidden="true">
      <Torso />
      <path d="M70 100 L80 120 L90 100" fill="#fff" stroke={INK} strokeWidth="2" />
      <path d="M77 112 L80 150 L83 112 L80 106 Z" fill={INK} />
      <path d="M66 100 L74 150 L80 220 M94 100 L86 150" fill="none" stroke={INK} strokeWidth="2.2" />
      <path d="M68 102 C60 128 66 142 76 144" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M92 102 C100 124 96 136 88 140" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="78" cy="148" r="6" fill="#fff" stroke={INK} strokeWidth="2.4" />
      <circle cx="78" cy="148" r="2" fill={INK} />
      <rect x="96" y="150" width="16" height="10" rx="1.5" fill="none" stroke={INK} strokeWidth="1.8" />
      <LeftArm />
      <g className="pp-arm-down">
        <Limb d="M118 112 C130 136 120 160 100 168" />
        <g transform="rotate(-24 96 170)">
          <rect x="70" y="160" width="46" height="30" rx="3" fill="#fff" stroke={INK} strokeWidth="2.2" />
          <path d="M76 168 H108 M76 174 H102 M76 180 H106" stroke={INK} strokeWidth="1.4" />
        </g>
        <Hand x={100} y={168} />
      </g>
      <g className="pp-head">
        <Face />
        <path d="M57 60 C52 30 108 26 103 58 C100 46 92 40 80 41 C68 42 62 48 60 62 Z" fill={INK} />
      </g>
      <ArmUp />
    </svg>
  );
}

export function Staff() {
  return (
    <svg className="pp" viewBox="0 0 160 220" aria-hidden="true">
      <Torso />
      <clipPath id="vest"><path d="M44 116 C48 108 58 104 68 104 L80 150 L92 104 C102 104 112 108 116 116 L120 220 L40 220 Z" /></clipPath>
      <path d="M44 116 C48 108 58 104 68 104 L80 150 L92 104 C102 104 112 108 116 116 L120 220 L40 220 Z" fill="#fff" stroke={INK} strokeWidth="2.2" />
      <g clipPath="url(#vest)" stroke={INK} strokeWidth="1" opacity=".55">
        {Array.from({ length: 22 }, (_, i) => <path key={i} d={`M38 ${112 + i * 5} H122`} />)}
      </g>
      <path d="M76 104 L80 110 L84 104 L82 140 L80 146 L78 140 Z" fill={INK} />
      <rect x="94" y="128" width="16" height="6" rx="1" fill="#fff" stroke={INK} strokeWidth="1.6" />
      <circle cx="80" cy="166" r="1.6" fill={INK} /><circle cx="80" cy="182" r="1.6" fill={INK} /><circle cx="80" cy="198" r="1.6" fill={INK} />
      <LeftArm />
      <g className="pp-arm-down">
        <Limb d="M118 112 C130 136 122 160 104 172" />
        <g transform="rotate(-20 110 172)">
          <rect x="96" y="166" width="30" height="11" rx="3" fill="#fff" stroke={INK} strokeWidth="2.2" />
          <rect x="124" y="162" width="9" height="19" rx="2" fill="#fff" stroke={INK} strokeWidth="2.2" />
          <path className="pp-rays" d="M138 164 L152 156 M139 171 L156 171 M138 178 L152 186" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
        </g>
        <Hand x={104} y={172} />
      </g>
      <g className="pp-head">
        <Face smile />
        <path d="M57 52 C54 28 106 26 103 52 Z" fill="#fff" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M101 50 Q118 50 124 58 L100 56 Z" fill="#fff" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
        <rect x="68" y="36" width="24" height="9" rx="1.5" fill="#fff" stroke={INK} strokeWidth="1.6" />
        <text x="80" y="43.2" textAnchor="middle" fontSize="6.5" fontWeight="700" fill={INK} fontFamily="system-ui">STAFF</text>
      </g>
      <ArmUp />
    </svg>
  );
}

/** The organiser at the control desk: headset on, laptop open, taps Approve. */
export function Organiser({ tapping }: { tapping: boolean }) {
  return (
    <svg className={`pp officer ${tapping ? 'tap' : ''}`} viewBox="0 0 160 220" aria-hidden="true">
      <Torso />
      <path d="M66 100 Q80 112 94 100" fill="none" stroke={INK} strokeWidth="2" />
      <g className="pp-head nod">
        <path d="M55 66 C50 30 110 28 105 66 C104 74 102 78 100 80 L60 80 C58 78 56 74 55 66 Z" fill={INK} />
        <Face smile />
        <path d="M58 54 C62 40 74 36 84 38 C76 42 70 48 66 58 Z" fill={INK} />
        <circle cx="80" cy="30" r="9" fill={INK} />
        <path d="M54 64 C52 34 108 34 106 64" fill="none" stroke={INK} strokeWidth="3" />
        <rect x="49" y="60" width="10" height="16" rx="4" fill="#fff" stroke={INK} strokeWidth="2.2" />
        <path d="M54 76 C56 88 64 92 72 90" fill="none" stroke={INK} strokeWidth="2" />
        <circle cx="72" cy="90" r="2.4" fill={INK} />
      </g>
      <path d="M20 196 L40 160 L120 160 L140 196 Z" fill="#fff" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M30 186 L46 166 L114 166 L130 186 Z" fill={SHADE} />
      <rect x="6" y="196" width="148" height="10" rx="2" fill="#fff" stroke={INK} strokeWidth="2.4" />
      <g className="pp-tap"><Limb d="M118 116 C132 140 124 160 104 174" /><Hand x={104} y={174} /></g>
      <Limb d="M42 116 C30 140 40 166 58 176" /><Hand x={58} y={176} />
    </svg>
  );
}

export const CAST = { police: Police, doctor: Doctor, staff: Staff };
export type Kind = keyof typeof CAST;
