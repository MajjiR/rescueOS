import type { Tag, Topic } from './tags';

export type Lang = 'en' | 'hi' | 'te';

export const NEEDS = [
  'rescue', 'medical', 'ambulance', 'stretcher', 'wheelchair', 'medicine', 'oxygen',
  'food', 'water', 'boat', 'shelter', 'blankets', 'fire', 'airlift',
  'security', 'crowd', 'repair',
] as const;
export type Need = (typeof NEEDS)[number];

export type Urgency = 'critical' | 'high' | 'medium' | 'low';
export type FieldKey = 'landmark' | 'people' | 'needs' | 'blocked' | 'urgency';

export type Fields = {
  landmark: string | null;
  heardAs?: string; // the words, when the place is a guess because they only sounded like it
  people: number | null;
  families: number | null;
  critical: number | null; // how many are in a critical state
  needs: Need[];
  qty: Partial<Record<Need, number>>; // "10 litres of water", "two stretchers"
  blocked: string[];
  urgency: Urgency;
  task?: string | null; // a short headline, when the model gave one: "Send a medical team"
  warning?: boolean; // a danger to know about, not only a request
};

/** What a message does: opens something, reports progress, closes it, or none of these. */
export type Intent = 'report' | 'update' | 'resolved' | 'talk';

/** How well a message was heard, and what kind it is. Without the AI there is only a tag. */
export type Reading = {
  tag: Tag;
  topic: Topic | null;
  confidence: 'high' | 'medium' | 'low' | null;
  doubtful: { heard: string; maybe: string[] }[]; // words that were probably misheard, and what they could be
  likely: string | null; // the whole message as it was most likely said
  sayAgain: string | null; // what to ask back on the radio
};

/** What the AI says a message changes. The store checks each one before making it. */
export type Changes = {
  requests: { fields: Fields; sameAs: string | null }[]; // sameAs: the open incident it only repeats
  progress: string[];
  finished: { item: string; knownBy: 'place' | 'speaker' | 'guess' }[];
  teams: { unitId: string; item: string; status: 'dispatched' | 'on the way' | 'reached' }[];
};

/** What the AI makes of the officer's own words. */
export type Command = {
  reply: string;
  requests: Changes['requests'];
  send: { unitId: string; item: string }[];
  finish: string[];
  reopen: string[];
  heardFrom: string[];
  alertAfterSec: number | null;
  tellEveryone: string | null;
  readings: WidgetReading[];
};

/** The AI's plan for the dashboard: how things stand, what to do next, which numbers to show. */
export type Board = { key: string; situation: string; next: { item: string; unitId: string | null; why: string }[]; risks?: { what: string; item: string | null }[]; tiles: string[] }; // risks: what could happen

/** Something that happened to an incident after it was reported. */
export type Update = { at: number; from: string; text: string; english?: string | null; kind: 'update' | 'resolved' | 'reopened' };

/** Where a name is on the map. "heard": somebody said it, nobody has said where it is yet. */
export type PlaceSource = 'scenario' | 'map' | 'officer' | 'heard';

export type LatLng = { lat: number; lng: number };
export type Role = 'responder' | 'volunteer' | 'victim' | 'officer' | 'system';
export type AckStatus = 'dispatched' | 'received' | 'on the way' | 'reached' | 'done';
export type UnitKind = 'team' | 'boat' | 'ambulance' | 'airlift' | 'fire' | 'supply';
export type ScenarioId = 'general' | 'cyclone' | 'flood' | 'earthquake' | 'fire' | 'pandemic' | 'crowd' | 'medical' | 'mining' | 'police' | 'aviation' | 'oilrig' | 'industry';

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
  title: string;
  warning: boolean;
  updates: Update[];
  maybe: { from: string; text: string } | null; // may have been reported over; the officer decides
  heardAt?: number; // the officer heard from the team some other way: the silence timer starts again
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

/** levels: an amount for each place or thing. board: a state in a word. trend: one number over time. */
export type WidgetKind = 'levels' | 'board' | 'trend';
/** What a widget watches. It never holds a reading. */
export type WidgetSpec = {
  title: string;
  kind: WidgetKind;
  about: string; // what belongs in it, so a message can be matched to it
  say: string; // an example of what fills it
  unit: string | null;
  limit: number | null;
  bad: 'above' | 'below'; // which side of the limit is the problem
  names: string[]; // rows shown before anybody speaks of them
  sample?: WidgetSample[]; // invented rows, only for the preview of a template
};
export type WidgetSample = { row: string; value: number | null; unit: string | null; status: string | null; tone: 'ok' | 'warn' | 'bad' | 'none' };
export type WidgetRow = {
  name: string;
  value: number | null;
  unit: string | null;
  status: string | null;
  tone: 'ok' | 'warn' | 'bad' | 'none';
  at: number | null;
  from: string | null; // who said it last, and in which words
  text: string | null;
  past: [at: number, value: number][];
};
export type LiveWidget = WidgetSpec & { id: string; rows: WidgetRow[]; heard?: boolean; why?: string; counts?: 'place' | 'need' };
// heard: made because somebody spoke of it, why: the AI's reason, counts: filled by counting the requests, not by readings
/** A widget the AI suggests. Each row names the message its value was said in. */
export type MadeWidget = { title: string; kind: WidgetKind | 'by_place' | 'by_need'; about: string; say: string; unit: string | null; why: string; rows: (WidgetSample & { message: string })[] };
/** A level or a state somebody said. `widget` is null when none of them fits; then `title` names a new one. */
export type WidgetReading = { widget: string | null; title: string | null; kind: WidgetKind; unit: string | null; row: string | null; value: number | null; status: string | null; tone: WidgetRow['tone'] };
/** A template somebody made. `base` gives it a colour and a tag. */
export type MyTemplate = { id: string; title: string; brief: string; base: ScenarioId; units: { name: string; kind: UnitKind }[]; widgets: WidgetSpec[] };

export type Snapshot = {
  widgets: LiveWidget[];
  active: boolean; // false: put to rest, takes no new messages
  clearedAt: number | null; // when everything was cleared, while that can be undone
  code: string;
  zone: Zone;
  hasScript: boolean;
  name: string;
  scenarioId: ScenarioId;
  center: LatLng;
  zoom: number;
  createdAt: number;
  now: number; // the server's clock, which every time in here is measured by
  quietAfterSec: number; // a team silent for longer than this raises an alert
  board: (Board & { fresh: boolean }) | null; // fresh: nothing has changed since it was planned
  reports: Report[];
  incidents: Incident[];
  dispatches: Dispatch[];
  units: Unit[];
  messages: Message[];
  members: Member[];
  places: { name: string; at: LatLng; state: 'blocked' | 'reported' | 'unchecked'; source: PlaceSource; kind?: string }[];
  mapPlaces: 'none' | 'looking' | 'found' | 'empty' | 'failed'; // looking for places on OpenStreetMap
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
  telegram: { ready: boolean; on: boolean; bot: string | null; error: string | null; followers: number; last: { at: number; text: string; sent: number; error: string | null } | null };
};

export type OpSummary = { code: string; name: string; scenarioId: ScenarioId; createdAt: number; incidents: number; reports: number; simulated: boolean; zone: Zone; pinned: boolean; active: boolean; lastAt: number };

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
  intent?: Intent; // how the server read it; phones leave it out
  itemId?: string | null; // the open incident it is about
  english?: string | null;
  readings?: WidgetReading[]; // levels and states for the widgets; left out, they are read by keyword
  changes?: Changes; // everything the AI read in it; used instead of the rules
};
