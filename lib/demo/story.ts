// The guided story of the public demo: one evening at the Scaler Hackathon, told in steps.
// Every step changes the operation and then explains what just happened. INVENTED events.
import { EMPTY_FIELDS } from '../extract';
import { createOp, dispatch, getOp, planDue, setBoard, setPlace, setQuietAfter, type Op } from '../store';
import type { Fields, Reading } from '../types';
import { forget, receive, rename, settle, transmissions, type Spoken } from './backend';

export const CODE = 'DEMO';

const fields = (landmark: string, task: string, needs: Fields['needs'], more: Partial<Fields> = {}): Fields => ({ ...EMPTY_FIELDS, landmark, task, needs, qty: {}, blocked: [], urgency: 'medium', ...more });
const sure = (tag: Reading['tag'], topic: Reading['topic']): Reading => ({ tag, topic, confidence: 'high', doubtful: [], likely: null, sayAgain: null });
const openAt = (op: Op, place: string, task?: string) => op.incidents.find((i) => i.status === 'open' && i.fields.landmark === place && (!task || i.title.includes(task)));
const send = (op: Op, team: string, place: string) => {
  const i = openAt(op, place), u = op.units.find((x) => x.name === team);
  if (i && u && !op.dispatches.some((d) => d.incidentId === i.id && d.unitId === u.id)) dispatch(op, i.id, u.id);
};

const MSG = {
  faint: {
    source: 'Channel 1, Radio 3', text: 'A student has fainted at the Food Court, send the medical team', reading: sure('emergency', 'medical'),
    changes: () => ({ requests: [{ fields: fields('Food Court', 'Send the medical team to a fainted student', ['medical'], { people: 1, critical: 1, urgency: 'critical' }), sameAs: null }] }),
  },
  garbled: {
    source: 'Channel 1, Radio 3', text: '700 4 stretches to foot cold',
    reading: {
      tag: 'task', topic: 'medical', confidence: 'low', likely: 'Send four stretchers to the Food Court', sayAgain: 'Confirm four stretchers to the Food Court, over.',
      doubtful: [{ heard: '700', maybe: ['send'] }, { heard: 'stretches', maybe: ['stretchers'] }, { heard: 'foot cold', maybe: ['Food Court'] }],
    },
  },
  again: {
    source: 'Channel 5, Radio 1', text: 'फूड कोर्ट में एक छात्र बेहोश पड़ा है, जल्दी डॉक्टर भेजो', lang: 'hi', english: 'A student is lying unconscious at the food court, send a doctor quickly', reading: sure('emergency', 'medical'),
    changes: (op) => ({ requests: [{ fields: fields('Food Court', 'Send a doctor', ['medical'], { people: 1, critical: 1, urgency: 'critical' }), sameAs: openAt(op, 'Food Court', 'fainted')?.id ?? null }] }),
  },
  crowd: {
    source: 'Channel 2, Radio 4', text: 'Gate B is getting overcrowded, people are pushing, we need security', reading: sure('warning', 'crowd'),
    changes: () => ({ requests: [{ fields: fields('Gate B', 'Send security, people are pushing', ['security', 'crowd'], { urgency: 'high', warning: true }), sameAs: null }] }),
  },
  over: {
    source: 'Channel 1, Radio 3', text: 'Food court, the student is fine now. Thank you, over', reading: sure('resolved', 'medical'),
    changes: (op) => ({ finished: op.incidents.filter((i) => i.status === 'open' && i.fields.landmark === 'Food Court').map((i) => ({ item: i.id, knownBy: 'place' as const })) }),
  },
} satisfies Record<string, Spoken>;

/** What the AI would plan now. `key` ties it to the state it was made for. */
function advise(op: Op, b: Omit<NonNullable<Op['board']>, 'key'>) {
  op.planAt = 0;
  op.board = null;
  const due = planDue(op);
  if (due) setBoard(op, { key: due.key, ...b });
}
const team = (op: Op, name: string) => op.units.find((u) => u.name === name)?.id ?? null;

export type Step = {
  title: string;
  text: string;
  /** what to point at; nothing means a card in the middle */
  at?: string;
  /** said over the radio first, word by word, before `then` files it */
  hear?: Spoken;
  then?: (op: Op) => void | Promise<void>;
  /** a dialog to open for this step: the words on its button */
  open?: 'Report' | 'Connectors';
  /** a button to press on the dashboard, by its words */
  press?: string;
  next?: string;
};

export const STEPS: Step[] = [
  { title: 'This is your event, live', at: '.ctl-map', text: 'The zone is drawn on a map once. The gates, the Food Court and the stage become names the AI listens for. Dark squares are your teams.' },
  {
    title: 'Somebody talks on a walkie-talkie', at: '.lp', hear: MSG.faint, next: 'What happens to it?',
    text: 'No app and no typing. A small USB dongle hears the radios you already have, and the words appear here as they are said.',
  },
  { title: 'The AI turns it into a task', at: '.ctl-queue .card', text: 'It understood what is needed, where, and how urgent it is. P1 means critical. The task is on the list and on the map before anybody picks up a pen.' },
  {
    title: 'A bad line does not cause a mistake', at: '.uc', hear: MSG.garbled, next: 'Yes, this is right',
    text: 'The radio heard “700 4 stretches to foot cold”. The AI marks the words it doubts, works out what was probably said, and does nothing until you agree. You can correct it, or ask them to say it again.',
  },
  {
    title: 'Corrected and filed', at: '.ctl-queue .card + .card', text: '“Send four stretchers to the Food Court” is now a task. A wrong message never reached a team.',
    then: async (op) => { const t = transmissions(op.code).find((x) => x.stage === 'unclear'); if (t) await settle(op, t.id, t.reading!.likely); },
  },
  { title: 'Same emergency, another language', at: '.ctl-queue .c-times', hear: MSG.again, text: 'A second volunteer reported it in Hindi. The AI compares the meaning, not the words, so you see one task marked ×2 and not two.' },
  {
    title: 'It tells you what to do next', at: '.next', next: 'Send the Medical Team', text: 'The AI looks at everything together: who is free, what is most urgent, and what could go wrong. You decide, with one click.',
    then: (op) => advise(op, {
      situation: 'A student is unconscious at the Food Court and nobody is on it yet. The Medical Team is free.', tiles: ['nobody_on_it', 'teams_free', 'need:medical', 'need:stretcher'],
      next: [{ item: openAt(op, 'Food Court', 'fainted')?.id ?? '', unitId: team(op, 'Medical Team'), why: 'Unconscious student, reported twice.' }],
      risks: [{ what: 'The student could get worse if the stretchers arrive after the doctor. Send both together.', item: openAt(op, 'Food Court', 'fainted')?.id ?? null }],
    }),
  },
  { title: 'The team is on its way', at: '.ctl-map', then: (op) => send(op, 'Medical Team', 'Food Court'), text: 'The line shows who is going where. The numbers at the top and the task itself update on their own.' },
  {
    title: 'Or just tell it', at: '.ctl-side', press: 'Send a free team to the most urgent one',
    text: 'Type or say what you want. Here we said “Send a free team to the most urgent one”. It did it, and lists exactly what it changed.',
  },
  {
    title: 'A team has gone quiet', at: '.qa', next: 'They answered', text: 'Security went to a pushing crowd at Gate B and has not said a word since. You get an alert with a sound, because silence can mean they are in trouble.',
    then: (op) => {
      receive(op, MSG.crowd);
      send(op, 'Security Team', 'Gate B');
      const i = openAt(op, 'Gate B');
      if (!i) return;
      // as if this had been going on for over a minute
      const ago = 75_000;
      i.createdAt -= ago;
      for (const r of op.reports) if (r.incidentId === i.id) r.at -= ago;
      for (const d of op.dispatches) if (d.incidentId === i.id) d.updatedAt -= ago;
      for (const other of op.incidents) if (other !== i) other.heardAt = Date.now();
      setQuietAfter(op, 60);
    },
  },
  {
    title: 'It closes by voice', at: '.ctl-queue', hear: MSG.over, text: '“The student is fine now” closes the Food Court tasks by itself. Nobody has to come back and tick a box. They are in the Resolved list now, and only Gate B is left.',
    then: (op) => { setQuietAfter(op, 900); const i = openAt(op, 'Gate B'); if (i) i.heardAt = Date.now(); },
  },
  { title: 'A one-page report, ready to print', at: '.rp-page', open: 'Report', text: 'What was asked, who went, how long it took, and what is still open. Made from the record when you ask for it.' },
  { title: 'And it reaches people outside', at: '.ax', open: 'Connectors', text: 'Anyone who types /start in our Telegram bot gets a message when something urgent happens. This demo sends no messages. The “Export Excel” button gives every task, event and message as tables for a database.', next: 'Finish' },
];

/** The operation as it is at the start of the story. */
export async function setScene(): Promise<Op> {
  forget(CODE);
  const made = await createOp('crowd', false, { name: 'Scaler Hackathon', center: { lat: 12.8386865, lng: 77.6648962 }, radius: 220 });
  const op = getOp(made!)!;
  rename(op, CODE);
  op.pinned = true;
  op.quietAfterSec = 900; // the story has its own moment for this
  for (const [name, lat, lng] of [
    ['Food Court', 12.8380, 77.6652], ['Gate A', 12.8396, 77.6641], ['Gate B', 12.8374, 77.6644], ['Main Stage', 12.8387, 77.6647],
    ['Medical Desk', 12.8390, 77.6657], ['Hacking Hall', 12.8383, 77.6637], ['Parking', 12.8399, 77.6653],
  ] as const) setPlace(op, name, { lat, lng });
  return op;
}

/** Bring the story to the start of step `to`: everything before it has happened. Used to go back. */
export async function replay(to: number): Promise<Op> {
  const op = await setScene();
  for (const s of STEPS.slice(0, to)) await play(op, s);
  return op;
}

export async function play(op: Op, s: Step) {
  if (s.hear) receive(op, s.hear);
  await s.then?.(op);
}
