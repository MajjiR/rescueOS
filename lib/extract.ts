// Rule-based extraction: transcript -> place, people, families, critical cases,
// needs with quantities, blocked routes, urgency.
// Pure TypeScript with no browser or server APIs, so a React Native app can reuse it.
// Speech recognisers rarely emit punctuation, so nothing here depends on commas.
//
// This is the fallback path. An AI model can replace `extract` when a key is
// set; the read-back and correction steps stay the same either way.

import { leavesDoubt, saysClosed, saysNeed, saysProgress } from './intent';
import { PLACES } from './scenarios';
import type { AckStatus, FieldKey, Fields, Intent, Need, Urgency } from './types';

const nfc = (s: string) => s.normalize('NFC').toLowerCase();
export const tokenize = (s: string) =>
  nfc(s).replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);

/** Keyword list from a |-separated string. Latin keywords match whole words
 *  (or as a prefix when they end in *); other scripts match as substrings,
 *  which absorbs Telugu and Hindi case endings. */
const K = (s: string) => s.normalize('NFC').split('|');
const isLatin = (s: string) => /^[a-z0-9 *]+$/.test(s);

const tokHas = (t: string | undefined, kws: string[]) =>
  !!t && kws.some((k) => (isLatin(k) ? (k.endsWith('*') ? t.startsWith(k.slice(0, -1)) : t === k) : t.includes(k)));

/** `norm` is the tokens joined by single spaces with a space at each end. */
const textHas = (norm: string, kws: string[]) =>
  kws.some((k) =>
    isLatin(k) ? (k.endsWith('*') ? norm.includes(' ' + k.slice(0, -1)) : norm.includes(` ${k} `)) : norm.includes(k),
  );

// ---------- numbers ----------

const NUM: Record<string, number> = {};
const addNums = (s: string) =>
  s.normalize('NFC').split(' ').forEach((pair) => {
    const [w, n] = pair.split(':');
    NUM[w] = Number(n);
  });
addNums('one:1 two:2 three:3 four:4 five:5 six:6 seven:7 eight:8 nine:9 ten:10 eleven:11 twelve:12 thirteen:13 fourteen:14 fifteen:15 sixteen:16 seventeen:17 eighteen:18 nineteen:19 twenty:20 thirty:30 forty:40 fifty:50 sixty:60 seventy:70 eighty:80 ninety:90 hundred:100');
// romanised Hindi ("do" is left out: it collides with English)
addNums('ek:1 teen:3 chaar:4 paanch:5 panch:5 chhe:6 saat:7 aath:8 nau:9 das:10 bees:20 pachas:50');
addNums('एक:1 दो:2 तीन:3 चार:4 पांच:5 पाँच:5 छह:6 छः:6 छे:6 सात:7 आठ:8 नौ:9 दस:10 ग्यारह:11 बारह:12 पंद्रह:15 बीस:20 पच्चीस:25 तीस:30 चालीस:40 पचास:50 साठ:60 सौ:100');
// romanised Telugu
addNums('okati:1 rendu:2 moodu:3 mudu:3 naalugu:4 nalugu:4 aidu:5 aaru:6 edu:7 enimidi:8 tommidi:9 padi:10 iddaru:2 mugguru:3 naluguru:4');
addNums('ఒక:1 ఒకటి:1 రెండు:2 మూడు:3 నాలుగు:4 ఐదు:5 అయిదు:5 ఆరు:6 ఏడు:7 ఎనిమిది:8 తొమ్మిది:9 పది:10 పన్నెండు:12 పదిహేను:15 ఇరవై:20 ముప్పై:30 నలభై:40 యాభై:50 వంద:100');

// Telugu counts people with their own forms (ఇద్దరు = two people) and glues
// endings on (ఆరుగురిని = six people, object). Longest stem first.
const TE_STEMS: [string, number][] = (
  [
    ['ఇద్దర', 2], ['ముగ్గుర', 3], ['నలుగుర', 4],
    ['పదిహేను', 15], ['పన్నెండు', 12], ['ఎనిమిది', 8], ['తొమ్మిది', 9], ['నాలుగు', 4],
    ['రెండు', 2], ['మూడు', 3], ['అయిదు', 5], ['ఐదు', 5], ['ఆరు', 6], ['ఏడు', 7], ['పది', 10],
  ] as [string, number][]
).map(([w, n]) => [w.normalize('NFC'), n]);

/** A number token; `people` is true when the word form itself counts people. */
function parseNum(t: string | undefined): { n: number; people: boolean } | null {
  if (!t) return null;
  if (/^\d+$/.test(t)) return { n: parseInt(t, 10), people: false };
  if (t in NUM) return { n: NUM[t], people: /^(iddaru|mugguru|naluguru)$/.test(t) };
  if (/[ఀ-౿]/.test(t)) {
    for (const [stem, n] of TE_STEMS) if (t.startsWith(stem)) return { n, people: true };
  }
  return null;
}

const PEOPLE = K('people|persons|person|members|survivors|rescued|trapped|stuck|stranded|safe|adults|villagers|residents|patients|patient|workers|log|logon|mandi|लोग|व्यक्ति|आदमी|मरीज|మంది|రోగుల');
const FAMILIES = K('families|family|households|parivar|परिवार|కుటుంబ');
const FILLER = K('more|extra|additional|new|और|ఇంకా');
// a number followed by one of these measures something else, not people
const NOT_PEOPLE = K('days|day|hours|hour|minutes|feet|foot|metres|meters|km|floors|floor|storey|storeys|times|दिन|घंटे|मंजिल|రోజు|గంట|అడుగు');
const UNIT_WATER = K('litre*|liter*|bottle*|cans|लीटर|बोतल|లీటర్|బాటిల్');
const UNIT_FOOD = K('packet*|meals|पैकेट|ప్యాకెట్');

// ---------- places ----------

const PLACE_TYPE = K('street|road|lane|colony|nagar|gali|galli|veedhi|chowk|bridge|basti|market|bazaar|puram|peta|palem|junction|circle|towers|apartments|complex|plaza|ward|camp|गली|रोड|सड़क|स्ट्रीट|लेन|नगर|चौक|कॉलोनी|వీధి|రోడ్|లేన్|నగర్|కాలనీ|సెంటర్');
const STOP = K('near|at|in|on|the|from|to|is|of|a|an|and|this|that|no|not|our|my|need|needs|relief|testing|पर|में|के|की|का|है|और|यह|वह|ఈ|ఆ');
const BLOCKED = K('blocked|block|closed|flooded|submerged|waterlogged|impassable|band|बंद|ब्लॉक|जाम|మూసుకు|మూసి|బ్లాక్');

const ALIASES = PLACES.flatMap((p) => p.aliases.map((a) => ({ place: p, toks: tokenize(a) }))).sort(
  (a, b) => b.toks.length - a.toks.length,
);

// Hindi keeps its postpositions as separate words, so a Hindi place word must
// match exactly ("लेन" must not match "लेने"); Telugu glues endings on (వీధిలో).
const isPlaceType = (t: string) =>
  PLACE_TYPE.some((k) => (/[\u0C00-\u0C7F]/.test(k) ? t.startsWith(k) : t === k));

const titleCase = (s: string) => s.replace(/(^|\s)(\p{L})/gu, (_, sp, ch) => sp + ch.toUpperCase());

// "gate A", "pump 3", "sector four": names every site uses, known or not
const SPOTS: Record<string, string> = Object.fromEntries(
  'gate|sector|block|zone|level|shaft|tunnel|stage|hall|platform|pump|pier|dock|tower|stand|checkpoint|entrance|exit|parking|tent|booth|building|pit|room|lab|ward'
    .split('|').map((w) => [w, w[0].toUpperCase() + w.slice(1)]).concat([['गेट', 'Gate'], ['గేట్', 'Gate'], ['గేటు', 'Gate']]),
);
const LETTERS: Record<string, string> = { 'ए': 'A', 'बी': 'B', 'सी': 'C', 'डी': 'D', 'ఏ': 'A', 'ఎ': 'A', 'బి': 'B', 'సి': 'C', 'డి': 'D' };
const AFTER_ARTICLE = K('man|woman|person|child|boy|girl|fire|fight|patient|crowd|group|lot|few|medical|team|big|small|huge|large');

function spotLabel(t: string[], i: number): string | null {
  const w = t[i];
  if (!w) return null;
  if (w === 'a') return tokHas(t[i + 1], AFTER_ARTICLE) ? null : 'A';
  if (/^[b-z]$/.test(w)) return w.toUpperCase();
  if (LETTERS[w]) return LETTERS[w];
  if (/^\d{1,3}$/.test(w)) return String(Number(w));
  // "at gate two people fell": a spoken number followed by people counts the people
  const n = parseNum(w);
  return n && !n.people && n.n <= 30 && !tokHas(t[i + 1], PEOPLE) ? String(n.n) : null;
}

type PlaceHit = { start: number; end: number; name: string; blocked: boolean };

function findPlaces(t: string[], known: string[]): PlaceHit[] {
  const hits: PlaceHit[] = [];
  const used = new Array(t.length).fill(false);

  // 0. places of this operation, whole words only, longest first
  const mine = known.map((name) => ({ name, toks: tokenize(name) })).filter((p) => p.toks.length).sort((a, b) => b.toks.length - a.toks.length);
  for (const { name, toks } of mine)
    for (let i = 0; i + toks.length <= t.length; i++) {
      if (toks.some((a, j) => used[i + j] || t[i + j] !== a) || (toks.at(-1) === 'a' && tokHas(t[i + toks.length], AFTER_ARTICLE))) continue;
      hits.push({ start: i, end: i + toks.length - 1, name, blocked: false });
      toks.forEach((_, j) => (used[i + j] = true));
    }

  // 0b. "gate A", "gate number 3"
  for (let i = 0; i < t.length - 1; i++) {
    const spot = SPOTS[t[i]];
    if (!spot || used[i]) continue;
    const at = /^(number|no|नंबर|నంబర్)$/.test(t[i + 1]) ? i + 2 : i + 1;
    const label = used[at] ? null : spotLabel(t, at);
    if (!label) continue;
    hits.push({ start: i, end: at, name: `${spot} ${label}`, blocked: false });
    for (let j = i; j <= at; j++) used[j] = true;
  }

  // 1. known places, longest alias first; the last word may carry an ending (వీధిలో)
  for (let i = 0; i < t.length; i++) {
    if (used[i]) continue;
    for (const { place, toks } of ALIASES) {
      const last = toks.length - 1;
      if (i + last >= t.length) continue;
      if (toks.every((a, j) => (j === last ? t[i + j].startsWith(a) : t[i + j] === a))) {
        hits.push({ start: i, end: i + last, name: place.name, blocked: false });
        for (let j = 0; j <= last; j++) used[i + j] = true;
        break;
      }
    }
  }

  // 2. unknown places: "<word> road / gali / వీధి"
  for (let i = 1; i < t.length; i++) {
    if (used[i] || used[i - 1] || !isPlaceType(t[i])) continue;
    const prev = t[i - 1];
    if (tokHas(prev, STOP) || tokHas(prev, BLOCKED) || parseNum(prev)) continue;
    hits.push({ start: i - 1, end: i, name: titleCase(`${prev} ${t[i]}`), blocked: false });
    used[i] = used[i - 1] = true;
  }
  hits.sort((a, b) => a.start - b.start);

  // 3. a "blocked" word marks the place just before it ("school lane is blocked",
  //    "स्कूल लेन बंद है"), else the place just after it ("blocked at school lane")
  t.forEach((tok, k) => {
    if (used[k] || !tokHas(tok, BLOCKED)) return;
    const before = hits.filter((p) => p.end < k && k - p.end <= 3).pop();
    const after = hits.find((p) => p.start > k && p.start - k <= 3);
    const hit = before ?? after;
    if (hit) hit.blocked = true;
  });
  return hits;
}

// ---------- needs and urgency ----------

const NEED_WORDS: [Need, string[]][] = [
  ['rescue', K('trapped|stuck|stranded|evacuat*|buried|rubble|fanse|phanse|फंसे|फँसे|फंसा|फँसा|मलबे|చిక్కుకు|శిథిలాల')],
  ['medical', K('doctor|fainted|injur*|bleed*|medical|hurt|fracture*|unconscious|wound*|burn*|burns|fever|breathe|breathing|ghayal|डॉक्टर|घायल|खून|बेहोश|बुखार|सांस|డాక్టర్|గాయ|వైద్య|రక్త|స్పృహ|జ్వర|ఊపిరి')],
  ['ambulance', K('ambulance*|एम्बुलेंस|एंबुलेंस|అంబులెన్స్')],
  ['stretcher', K('stretcher*|स्ट्रेचर|స్ట్రెచర్')],
  ['wheelchair', K('wheelchair*|wheel chair|व्हीलचेयर|వీల్ చైర్|వీల్చైర్')],
  ['medicine', K('medicine*|tablets|insulin|davai|dawa|दवा|మందులు')],
  ['oxygen', K('oxygen|ऑक्सीजन|ఆక్సిజన్')],
  ['food', K('food|khana|meal*|hungry|ration*|tindi|खाना|खाने|भोजन|भूख|राशन|ఆహార|భోజన|అన్నం|ఆకలి|రేషన్')],
  ['water', K('water|pani|paani|neellu|पानी|నీళ్ల|నీరు|మంచినీ')],
  ['boat', K('boat*|naav|नाव|పడవ|బోటు')],
  ['shelter', K('shelter|tent*|आश्रय|ఆశ్రయ')],
  ['blankets', K('blanket*|कंबल|దుప్పట్ల')],
  ['fire', K('fire|smoke|flames|आग|धुआं|दमकल|మంటలు|పొగ|అగ్ని')],
  ['security', K('security|guards|fight|fighting|theft|stolen|weapon|suspicious|सिक्योरिटी|सुरक्षा|సెక్యూరిటీ')],
  ['crowd', K('crowd control|crowd is building|crowd building|crowd is growing|overcrowded|stampede|pushing|भीड़ बढ*|भीड़ नियंत्रण|రద్దీ పెరు')],
  ['repair', K('repair|broken|sparking|leaking|power cut|no power|not working|मरम्मत|మరమ్మతు')],
  ['airlift', K('airlift*|helicopter*|chopper|हेलीकॉप्टर|హెలికాప్టర్')],
];
const needOfToken = (t: string | undefined) => NEED_WORDS.find(([, kws]) => tokHas(t, kws))?.[0] ?? null;

const CRITICAL = K('unconscious|fainted|collapsed|stampede|not breathing|cannot breathe|cant breathe|bleed*|drown*|critical|dying|heart attack|serious|severe*|buried|smoke|बेहोश|खून|डूब|गंभीर|सांस|స్పృహ|రక్త|సీరియస్|ఊపిరి|విషమ');
const HIGH = K('trapped|stuck|stranded|urgent*|emergency|immediately|quick*|elderly|child*|kid*|baby|infant|pregnant|injur*|stretcher*|rising|roof*|fire|burn*|burns|fracture*|fever|jaldi|जल्दी|फंसे|फँसे|बुजुर्ग|बच्च|गर्भवती|घायल|तुरंत|स्ट्रेचर|बुखार|आग|త్వరగా|చిక్కుకు|వృద్ధ|పిల్లల|గర్భ|వెంటనే|స్ట్రెచర్|జ్వర|మంటలు');
const CRITICAL_COUNT = K('critical|serious|unconscious|dying|गंभीर|बेहोश|సీరియస్|విషమ');

// "water is rising" is flooding, not a request for drinking water
const FLOOD_WATER = [
  /(flood )?water (is |level |levels |has )*(rising|rose|risen|entered|logging|everywhere|coming|flowing|increasing)/g,
  /flood water/g,
  /पानी (भर|बढ|घुस)\S*/g,
  /నీళ్లు (వచ్చ|పెరుగు|చేర)\S*/g,
];

const LEVELS: [Urgency, string[]][] = [
  ['critical', K('critical|serious|गंभीर|సీరియస్|అత్యవసర')],
  ['high', K('high|urgent|ज़्यादा|ज्यादा|ఎక్కువ')],
  ['medium', K('medium|moderate|मध्यम|మధ్యస్థ')],
  ['low', K('low|normal| कम |తక్కువ')],
];

// ---------- main entry ----------

type Analysis = {
  fields: Fields;
  places: PlaceHit[];
  firstNumber: number | null;
  level: Urgency | null;
  /** true when the sentence carries rescue information, not just chatter */
  meaningful: boolean;
};

function analyse(text: string, known: string[] = []): Analysis {
  const t = tokenize(text);
  const places = findPlaces(t, known);
  // "boat two", "ambulance 108" name a unit; they are not a need or a count
  const callsign = new Set<number>();
  t.forEach((tok, i) => {
    const kind = needOfToken(tok);
    if (kind && kind !== 'rescue' && kind !== 'medical' && parseNum(t[i + 1]) && !tokHas(t[i + 2], PEOPLE) && !tokHas(t[i + 2], FAMILIES) && !tokHas(t[i + 2], UNIT_WATER) && !tokHas(t[i + 2], UNIT_FOOD)) {
      callsign.add(i).add(i + 1);
    }
  });
  const inPlace = (i: number) => callsign.has(i) || places.some((p) => i >= p.start && i <= p.end);

  let people: number | null = null;
  let peopleMarked = false;
  let families: number | null = null;
  let critical: number | null = null;
  let firstNumber: number | null = null;
  let loose: number | null = null; // a number with nothing after it to say what it counts
  const qty: Fields['qty'] = {};

  for (let i = 0; i < t.length; i++) {
    if (inPlace(i)) continue;
    const num = parseNum(t[i]);
    if (!num) continue;
    firstNumber ??= num.n;
    // skip one filler word: "two more boats"
    const a = tokHas(t[i + 1], FILLER) ? i + 2 : i + 1;
    const ahead = [t[a], t[a + 1], t[a + 2]];

    if (tokHas(t[a], FAMILIES)) { families = num.n; continue; }
    // "six rescued", "छह लोगों" — so "one elderly woman" does not win over "six rescued"
    if (tokHas(t[a], PEOPLE)) {
      if (!peopleMarked) people = num.n;
      peopleMarked = true;
      continue;
    }
    // "10 litres", "40 food packets", "सौ खाने के पैकेट"
    if (ahead.some((x) => tokHas(x, UNIT_WATER))) { qty.water = num.n; continue; }
    if (ahead.some((x) => tokHas(x, UNIT_FOOD))) { qty.food = num.n; continue; }
    // "two stretchers", "5 blankets", "two oxygen cylinders"
    const counted = needOfToken(t[a]);
    if (counted && counted !== 'rescue' && counted !== 'medical' && counted !== 'fire') { qty[counted] = num.n; continue; }
    if (tokHas(t[a], NOT_PEOPLE)) continue;
    // "one is critical", "दो गंभीर हैं", "one man unconscious"
    if (ahead.slice(0, 2).some((x) => tokHas(x, CRITICAL_COUNT))) { critical = num.n; continue; }
    // Telugu people-forms (ఇద్దరు), or a people word one step further on ("ten more people")
    if (!peopleMarked && (num.people || tokHas(t[a + 1], PEOPLE))) {
      people = num.n;
      peopleMarked = true;
      continue;
    }
    loose ??= num.n;
  }
  if (people == null && families == null) people = loose;

  // needs are read from the words outside place names ("Hospital Road" is not a medical need)
  let norm = ` ${t.filter((_, i) => !inPlace(i)).join(' ')} `;
  for (const re of FLOOD_WATER) norm = norm.replace(re, ' rising ');

  const needs = NEED_WORDS.filter(([n, kws]) => textHas(norm, kws) || qty[n] != null).map(([n]) => n);
  const urgency: Urgency =
    critical || textHas(norm, CRITICAL) ? 'critical' : textHas(norm, HIGH) ? 'high' : needs.length ? 'medium' : 'low';
  const level = LEVELS.find(([, kws]) => textHas(norm, kws))?.[0] ?? null;

  const blockedNames = new Set(places.filter((p) => p.blocked).map((p) => p.name));
  const landmark = (places.find((p) => !blockedNames.has(p.name)) ?? places[0])?.name ?? null;

  const fields: Fields = { landmark, people, families, critical, needs, qty, blocked: [...blockedNames], urgency };
  const meaningful = needs.length > 0 || blockedNames.size > 0 || families != null || critical != null || peopleMarked;
  return { fields, places, firstNumber, level, meaningful };
}

/** `known`: the names of this operation's own places. */
export const extract = (text: string, known?: string[]): Fields => analyse(text, known).fields;

/** A report, or just talk on the channel? */
export const isReport = (text: string, known?: string[]): boolean => analyse(text, known).meaningful;

/** What a message does, by the rules alone. */
export function intentOf(text: string, known?: string[]): Intent {
  if (saysClosed(text)) return 'resolved';
  if (saysProgress(text) && !saysNeed(text)) return 'update';
  if (isReport(text, known)) return 'report';
  return leavesDoubt(text) ? 'update' : 'talk';
}

export const EMPTY_FIELDS: Fields = {
  landmark: null, people: null, families: null, critical: null, needs: [], qty: {}, blocked: [], urgency: 'low',
};

// ---------- confirm, correct, acknowledge ----------

const NO = K('no|nope|wrong|incorrect|not|nahi|nahin|galat|kaadu|kadu|tappu|नहीं|नही|गलत|కాదు|తప్పు|వద్దు');
const YES = K('yes|yeah|yep|yup|correct|right|ok|okay|haan|han|sahi|theek|avunu|sare|हाँ|हां|जी|सही|ठीक|అవును|సరే|కరెక్ట్');

export function yesNo(text: string): 'yes' | 'no' | null {
  const norm = ` ${tokenize(text).join(' ')} `;
  if (textHas(norm, NO)) return 'no';
  if (textHas(norm, YES)) return 'yes';
  return null;
}

const FIELD_WORDS: [FieldKey, string[]][] = [
  ['landmark', K('place|location|landmark|address|जगह|स्थान|స్థల|చోటు')],
  ['people', K('people|count|number|persons|families|लोग|संख्या|మంది|సంఖ్య')],
  ['needs', K('need|needs|रूरत|అవసర')],
  ['blocked', K('blocked|lane|lanes|road|रास्त|దారి|దారులు')],
  ['urgency', K('urgency|urgent|priority|स्थिति|స్థాయి')],
];

export function detectField(text: string): FieldKey | null {
  const norm = ` ${tokenize(text).join(' ')} `;
  return FIELD_WORDS.find(([, kws]) => textHas(norm, kws))?.[0] ?? null;
}

const NONE = K('none|nothing|nobody|zero|कुछ नहीं|कोई नहीं|ఏమీ లేదు|ఏమీ లేవు|లేదు');

/** Turn a spoken correction into a patch for only the fields it mentions.
 *  With `target` set (the speaker already said which field is wrong), the
 *  whole utterance is read as the new value of that one field. */
export function correction(text: string, target: FieldKey | null): Partial<Fields> {
  const a = analyse(text);
  const f = a.fields;
  const norm = ` ${tokenize(text).join(' ')} `;
  const none = textHas(norm, NONE);
  const patch: Partial<Fields> = {};
  const counts = () => {
    if (f.people != null) patch.people = f.people;
    if (f.families != null) patch.families = f.families;
    if (f.critical != null) patch.critical = f.critical;
  };

  if (target === 'landmark') {
    const spoken = titleCase(tokenize(text).join(' '));
    if (a.places[0] || spoken) patch.landmark = a.places[0]?.name ?? spoken;
  } else if (target === 'people') {
    counts();
    if (!Object.keys(patch).length && a.firstNumber != null) patch.people = a.firstNumber;
  } else if (target === 'needs') {
    if (f.needs.length || none) Object.assign(patch, { needs: f.needs, qty: f.qty });
  } else if (target === 'blocked') {
    if (a.places.length || none) patch.blocked = [...new Set(a.places.map((p) => p.name))];
  } else if (target === 'urgency') {
    if (a.level) patch.urgency = a.level;
  } else {
    // "no, eight people" / "no, it is market road"
    if (a.places.some((p) => !p.blocked)) patch.landmark = f.landmark;
    counts();
    if (f.needs.length) Object.assign(patch, { needs: f.needs, qty: f.qty });
    if (f.blocked.length) patch.blocked = f.blocked;
    if (a.level) patch.urgency = a.level;
  }
  return patch;
}

const ACKS: [AckStatus, string[]][] = [
  ['done', K('done|completed|complete|finished|ho gaya|हो गया|पूरा|పూర్తి|అయిపోయింది')],
  ['reached', K('reached|arrived|pahunch*|पहुंच|पहुँच|చేరుకు|చేరా')],
  ['on the way', K('on the way|coming|moving|leaving|nikal*|raste|रास्ते|निकल|వస్తున్న|బయలుదేర|దారిలో')],
  ['received', K('received|copy|roger|understood|mil gaya|मिल गया|समझ|అందింది|అర్థమైంది')],
];

export function ackFromSpeech(text: string): AckStatus | null {
  const norm = ` ${tokenize(text).join(' ')} `;
  return ACKS.find(([, kws]) => textHas(norm, kws))?.[0] ?? null;
}

export function priorityOf(f: Fields): 1 | 2 | 3 | 4 {
  if (f.urgency === 'critical') return 1;
  if (f.urgency === 'high') return 2;
  return f.needs.length ? 3 : 4;
}
