// The hero ribbon: a raw, noisy radio call drifts in from the left, passes
// through the VoiceLink OS pill, and leaves on the right as a clean, structured
// incident. Pure SVG text-on-a-path, animated with SMIL (no JavaScript).

const RAW = 'kshh… singh nagar lo aaruguru chikkukunnaru… kshh… okaru critical… do stretcher chahiye… बुडमेरु पुल बंद है… over… kshh… ';
const CLEAN = 'P1 · Singh Nagar · 6 people trapped · 1 critical · needs 2 stretchers · route blocked: Budameru Bridge · awaiting officer approval  ·  ';

export default function Ribbon() {
  return (
    <div className="rb" aria-hidden="true">
      <svg viewBox="0 0 1440 300" preserveAspectRatio="xMidYMid slice">
        <defs>
          <path id="rb-in" d="M-160 250 C 160 290, 380 120, 720 160" />
          <path id="rb-out" d="M720 160 C 1000 195, 1180 40, 1620 70" />
        </defs>
        <text className="rb-raw">
          <textPath href="#rb-in" startOffset="0">
            {RAW.repeat(4)}
            <animate attributeName="startOffset" from="-2400" to="0" dur="38s" repeatCount="indefinite" />
          </textPath>
        </text>
        <use href="#rb-out" className="rb-band" />
        <text className="rb-clean" dy="6">
          <textPath href="#rb-out" startOffset="0">
            {CLEAN.repeat(4)}
            <animate attributeName="startOffset" from="0" to="-2400" dur="38s" repeatCount="indefinite" />
          </textPath>
        </text>
      </svg>
      <div className="rb-pill">
        {Array.from({ length: 11 }, (_, i) => <i key={i} style={{ ['--k' as string]: i }} />)}
      </div>
    </div>
  );
}
