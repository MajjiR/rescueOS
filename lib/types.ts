export type Lang = 'en' | 'hi' | 'te';

export const NEEDS = [
  'rescue', 'medical', 'ambulance', 'stretcher', 'wheelchair', 'medicine', 'oxygen',
  'food', 'water', 'boat', 'shelter', 'blankets', 'fire', 'airlift',
] as const;
export type Need = (typeof NEEDS)[number];

export type Urgency = 'critical' | 'high' | 'medium' | 'low';
export type FieldKey = 'landmark' | 'people' | 'needs' | 'blocked' | 'urgency';

export type Fields = {
  landmark: string | null;
  people: number | null;
  families: number | null;
  critical: number | null; // how many are in a critical state
  needs: Need[];
  qty: Partial<Record<Need, number>>; // "10 litres of water", "two stretchers"
  blocked: string[];
  urgency: Urgency;
};

export type LatLng = { lat: number; lng: number };
export type Role = 'responder' | 'volunteer' | 'victim' | 'officer' | 'system';
export type AckStatus = 'dispatched' | 'received' | 'on the way' | 'reached' | 'done';
export type UnitKind = 'team' | 'boat' | 'ambulance' | 'airlift' | 'fire' | 'supply';
export type ScenarioId = 'cyclone' | 'flood' | 'earthquake' | 'fire' | 'pandemic';

/** Everything said in an operation lands in the channel. */
export type Message = {
  id: string;
  at: number;
  from: string;
  role: Role;
  unitId: string | null;
  text: string;
  lang: Lang;
  kind: 'report' | 'talk' | 'ack' | 'dispatch';
  english?: string; // translation for the officer, when the original is not English
  reportId: string | null;
  loc: LatLng | null;
  simulated: boolean;
};

export type Report = {
  id: string;
  clientId: string; // made on the phone, so a retried sync never duplicates
  at: number;
  from: string;
  role: Role;
  transcript: string;
  english?: string; // translation for the officer, when the original is not English
  corrections: string[];
  lang: Lang;
  fields: Fields;
  gps: LatLng | null; // where the phone was
  loc: LatLng; // where the incident is placed on the map
  incidentId: string;
  simulated: boolean;
};

export type Incident = {
  id: string;
  reportIds: string[];
  fields: Fields; // combined from its reports
  priority: 1 | 2 | 3 | 4;
  loc: LatLng;
  located: boolean; // false: nobody said where, so it is shown at the centre of the zone
  dupOf: string | null; // likely duplicate of this incident, waiting for the officer
  status: 'open' | 'resolved';
  createdAt: number;
};

export type Unit = {
  id: string;
  name: string;
  kind: UnitKind;
  base: LatLng;
  pos: LatLng;
  status: AckStatus | 'idle';
};

export type Dispatch = {
  id: string;
  unitId: string;
  incidentId: string;
  instruction: string;
  status: AckStatus;
  createdAt: number;
  updatedAt: number;
};

export type Member = { name: string; role: Role; unitId: string | null; pos: LatLng | null; lastSeen: number };

/** A rescue zone: a circle, or a polygon the officer drew. For a polygon,
 *  `center` and `radius` describe the circle around it (used for map zoom and the radar). */
export type Zone = { center: LatLng; radius: number; polygon?: LatLng[] }; // radius in metres

export type Snapshot = {
  code: string;
  zone: Zone;
  hasScript: boolean;
  name: string;
  scenarioId: ScenarioId;
  center: LatLng;
  zoom: number;
  createdAt: number;
  reports: Report[];
  incidents: Incident[];
  dispatches: Dispatch[];
  units: Unit[];
  messages: Message[];
  members: Member[];
  places: { name: string; at: LatLng; state: 'blocked' | 'reported' | 'unchecked' }[];
  counters: {
    critical: number;
    people: number;
    families: number;
    medical: number;
    food: number;
    water: number;
    blocked: number;
    unchecked: number;
    resolved: number;
  };
  /** what is still needed across open incidents: stated quantity, and how many places asked */
  totals: Partial<Record<Need, { qty: number; places: number }>>;
  sim: { running: boolean; done: boolean; speed: number; step: number; steps: number } | null;
  phoneUrls: string[];
};

export type OpSummary = { code: string; name: string; scenarioId: ScenarioId; createdAt: number; incidents: number; reports: number; simulated: boolean; zone: Zone };

/** What a phone posts when someone speaks. */
export type SayInput = {
  clientId: string;
  from: string;
  role: Role;
  unitId: string | null;
  text: string;
  lang: Lang;
  gps: LatLng | null;
  kind: 'report' | 'talk';
  fields?: Fields; // present for a confirmed report
  corrections?: string[];
};
