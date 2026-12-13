// What kind of message something is, and the radio words that give it away in each line of work.
// The AI reads the list as guidance; without it, the same words decide the tag.

export const TAGS = {
  emergency: 'Emergency',
  task: 'Task',
  warning: 'Warning',
  update: 'Update',
  resolved: 'Resolved',
  question: 'Question',
  instruction: 'Instruction',
  check: 'Radio check',
  casual: 'Casual',
  unclear: 'Unclear',
} as const;
export type Tag = keyof typeof TAGS;

export const TAG_MEANING: Record<Tag, string> = {
  emergency: 'somebody is in danger of their life now, or something is happening that will hurt people within minutes',
  task: 'something is needed or has to be done, and nobody is in immediate danger',
  warning: 'a danger or a growing problem that has not hurt anybody yet',
  update: 'news about something already going on: going, arrived, progress, position, a routine status report',
  resolved: 'something is over, fixed or no longer needed',
  question: 'asks for information',
  instruction: 'tells a person or vehicle what to do as routine: hold, clear to land, move to, stand by',
  check: 'tests the radio or the sound: "hello hello", "testing", "do you copy", "is it working"',
  casual: 'greetings, names, thanks, jokes, chatter, anything with no bearing on the work',
  unclear: 'no sense can be made of it',
};

export const TOPICS = [
  'medical', 'fire', 'explosion or gas', 'hazardous material', 'person missing', 'person trapped', 'crowd', 'security or crime', 'vehicle or traffic', 'aircraft',
  'equipment fault', 'structure', 'weather or flood', 'supplies', 'access', 'evacuation', 'communication', 'other',
] as const;
export type Topic = (typeof TOPICS)[number];

/** Radio words of each line of work that change how a sentence should be taken. */
const FIELDS: { name: string; words: Partial<Record<Tag, string[]>> }[] = [
  { name: 'Any radio', words: {
    emergency: ['mayday', 'emergency', 'sos', 'man down', 'person down', 'not breathing', 'unconscious', 'life threatening', 'code red'],
    warning: ['pan pan', 'caution', 'danger', 'stay clear', 'keep away'],
    resolved: ['all clear', 'stand down', 'cancel the call', 'false alarm', 'situation normal'],
    check: ['radio check', 'testing', 'mic check', 'how do you read', 'do you copy', 'come in', 'hello hello'],
    instruction: ['stand by', 'hold position', 'proceed to'],
  } },
  { name: 'Air traffic control and airports', words: {
    emergency: ['squawk 7700', 'engine failure', 'engine fire', 'cabin fire', 'loss of control', 'ditching', 'crash landing', 'smoke in the cockpit', 'emergency descent'],
    warning: ['minimum fuel', 'bird strike', 'wind shear', 'runway incursion', 'tcas', 'traffic alert', 'foreign object on the runway', 'squawk 7600', 'terrain ahead'],
    instruction: ['cleared to land', 'cleared for takeoff', 'hold short', 'go around', 'line up and wait', 'taxi to', 'climb and maintain', 'descend and maintain', 'squawk', 'contact tower'],
    update: ['airborne', 'on final', 'runway vacated', 'holding short', 'on blocks'],
  } },
  { name: 'Oil rigs and offshore', words: {
    emergency: ['man overboard', 'blowout', 'well control', 'gas release', 'h2s alarm', 'abandon rig', 'muster stations', 'helicopter down'],
    warning: ['kick', 'gas reading', 'mud loss', 'pressure rising', 'dropped object', 'high h2s', 'vessel drifting'],
    task: ['permit to work', 'hot work permit', 'crane lift', 'supply boat'],
    resolved: ['well is shut in', 'well secured', 'all personnel accounted for'],
  } },
  { name: 'Industry and plants', words: {
    emergency: ['caught in the machine', 'electrocuted', 'chemical burn', 'boiler explosion', 'arc flash'],
    warning: ['near miss', 'leak', 'spill', 'overheating', 'high temperature', 'pressure high', 'guard is off', 'sparking'],
    task: ['lock out', 'lockout tagout', 'maintenance needed', 'machine stopped', 'forklift needed', 'line is down'],
    resolved: ['line is running', 'machine is back', 'isolated and safe'],
  } },
  { name: 'Mines', words: {
    emergency: ['roof fall', 'cave in', 'inundation', 'trapped underground', 'explosion underground', 'self rescuer'],
    warning: ['methane', 'gas percentage', 'roof cracking', 'strata movement', 'ventilation failure', 'water rising'],
    task: ['blasting', 'pump needed', 'timbering'],
  } },
  { name: 'Disaster management', words: {
    emergency: ['buried', 'swept away', 'drowning', 'trapped', 'building collapsed', 'stranded on the roof'],
    warning: ['water level rising', 'landslide', 'aftershock', 'embankment', 'cyclone warning', 'cracks'],
    task: ['relief material', 'food packets', 'evacuate', 'shelter', 'boat needed', 'airlift'],
  } },
  { name: 'Fire service', words: {
    emergency: ['working fire', 'persons reported', 'firefighter down', 'flashover', 'backdraft', 'evacuate the building now', 'out of air', 'low air'],
    warning: ['gas cylinder', 'smoke seen', 'possible collapse', 'spreading'],
    task: ['need water supply', 'need more hose', 'ladder needed', 'second alarm', 'send another engine'],
    resolved: ['fire under control and out', 'knocked down', 'fire is out', 'damping down complete'],
  } },
  { name: 'Police', words: {
    emergency: ['officer down', 'shots fired', 'active shooter', 'hostage', 'stabbing', 'officer needs assistance', '10-33', 'code 3'],
    warning: ['suspicious object', 'suspicious person', 'armed', 'unattended bag', 'mob', 'be on the lookout'],
    task: ['need backup', 'send patrol', 'traffic jam', 'vehicle check', 'cordon', 'lost child'],
    update: ['in pursuit', 'suspect in custody', '10-97', 'on scene'],
    check: ['10-9'],
    resolved: ['code 4', 'area secured', '10-98'],
  } },
  { name: 'Events and crowds', words: {
    emergency: ['stampede', 'crowd crush', 'people are falling', 'stage collapse'],
    warning: ['overcrowded', 'crowd building', 'pushing at the gate', 'barrier is moving'],
    task: ['lost child', 'open another gate', 'need volunteers', 'water needed'],
  } },
  { name: 'Medical', words: {
    emergency: ['cardiac arrest', 'heart attack', 'code blue', 'cpr', 'heavy bleeding', 'seizure', 'stroke', 'anaphylaxis'],
    task: ['stretcher', 'first aid', 'wheelchair', 'fainted', 'need a doctor', 'medicine'],
    resolved: ['patient is stable', 'patient shifted', 'patient handed over'],
  } },
];

/** The list as the AI reads it. The words guide; the sentence decides. */
export const radioWords = () =>
  FIELDS.map((f) => `${f.name}. ${Object.entries(f.words).map(([tag, ws]) => `${tag}: ${ws!.join(', ')}`).join('. ')}.`).join('\n');

const ORDER: Tag[] = ['emergency', 'warning', 'resolved', 'task', 'update', 'instruction', 'check'];

/** The tag by words alone, when the AI is not there. Null when none of them is in it. */
export function tagByWords(text: string): Tag | null {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
  return ORDER.find((tag) => FIELDS.some((f) => f.words[tag]?.some((w) => t.includes(` ${w.replace(/[^a-z0-9]+/g, ' ')} `)))) ?? null;
}
