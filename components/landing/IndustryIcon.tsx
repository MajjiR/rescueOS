// Line icons for the industries section (24px grid, drawn for VoiceLink OS, currentColor).
const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

const PATHS: Record<string, string[]> = {
  usb: ['M9 3h6v5H9z', 'M7 8h10v9a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3V8z', 'M11 5h.01M13 5h.01'],
  oilrig: ['M12 3l-4 18M12 3l4 18M9 12h6M8 17h8M4 21h16'],
  crowd: ['M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M2 20c0-3 3-5 6-5s6 2 6 5M14 15c3 0 8 1 8 5'],
  mic: ['M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z', 'M5 11a7 7 0 0 0 14 0M12 18v3'],
  wave: ['M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10M21 12h0'],
  brain: ['M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a2 2 0 0 0-3-1z', 'M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1'],
  approve: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M8 12l3 3 5-6'],
  layers: ['M12 3l9 5-9 5-9-5 9-5z', 'M3 13l9 5 9-5'],
  globe: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18'],
  audit: ['M6 3h9l4 4v14H6z', 'M14 3v5h5M9 13h7M9 17h5'],
  code: ['M8 8l-5 4 5 4M16 8l5 4-5 4M14 4l-4 16'],
  rescue: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 8v8M8 12h8'],
  police: ['M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z', 'M12 9l.9 1.9 2 .3-1.5 1.4.4 2L12 13.6l-1.8 1 .4-2-1.5-1.4 2-.3L12 9z'],
  fire: ['M12 3c1 3 4.5 5 4.5 9.5A4.5 4.5 0 0 1 12 17a4.5 4.5 0 0 1-4.5-4.5c0-2 1-3.5 2-4.5.3 1.5 1 2.5 2 3C11 8.5 11.5 6 12 3z'],
  hospital: ['M4 4h16v16H4z', 'M12 8v8M8 12h8'],
  events: ['M3 8a2 2 0 0 0 0 4v4h18v-4a2 2 0 0 1 0-4V4H3v4z', 'M15 4v16'],
  warehouse: ['M3 8l9-5 9 5v10l-9 5-9-5V8z', 'M3 8l9 5 9-5M12 13v10'],
  mine: ['M2 20l7-12 4 6 3-4 6 10H2z', 'M9 8l2-3 2 3'],
  factory: ['M3 20V10l5 3V10l5 3V7h8v13H3z', 'M7 20v-3M11 20v-3M15 20v-3'],
  ports: ['M4 15h16l-2.5 4.5h-11L4 15z', 'M12 4v11M8 8h8', 'M7 11c0-3 2-5 5-5s5 2 5 5'],
  farms: ['M12 21V9', 'M12 9c-2-2-2-4 0-6 2 2 2 4 0 6zM12 13c-2.5-.5-4-2.5-4-4.5 2.5.5 4 2.5 4 4.5zM12 13c2.5-.5 4-2.5 4-4.5-2.5.5-4 2.5-4 4.5z'],
  construction: ['M4 20h16', 'M8 20V6h8', 'M16 6l3 3v5', 'M12 6v4'],
  security: ['M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z', 'M9 12l2 2 4-4'],
};

export function IndustryIcon({ kind }: { kind: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      {(PATHS[kind] ?? PATHS.rescue).map((d, i) => <path key={i} {...P} d={d} />)}
    </svg>
  );
}
