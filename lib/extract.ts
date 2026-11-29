// Rule-based extraction: transcript -> landmark, people, needs, blocked lanes, urgency.
// Pure TypeScript with no browser or server APIs, so the React Native app can reuse it.
// Speech recognisers rarely emit punctuation, so nothing here depends on commas.

import { PLACES } from './gazetteer';
import type { AckStatus, FieldKey, Fields, Need, Urgency } from './types';

const nfc = (s: string) => s.normalize('NFC').toLowerCase();
export const tokenize = (s: string) =>
  nfc(s).replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);

/** Keyword list from a |-separated string. Latin keywords match whole words
 *  (or as a prefix when they end in *); other scripts match as substrings,
 *  which absorbs Telugu and Hindi case endings. */
const K = (s: string) => s.normalize('NFC').split('|');
const isLatin = (s: string) => /^[a-z0-9 *]+$/.test(s);

const tokHas = (t: string, kws: string[]) =>
  kws.some((k) => (isLatin(k) ? (k.endsWith('*') ? t.startsWith(k.slice(0, -1)) : t === k) : t.includes(k)));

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
addNums('one:1 two:2 three:3 four:4 five:5 six:6 seven:7 eight:8 nine:9 ten:10 eleven:11 twelve:12 thirteen:13 fourteen:14 fifteen:15 sixteen:16 seventeen:17 eighteen:18 nineteen:19 twenty:20 thirty:30 forty:40 fifty:50 sixty:60 hundred:100');
// romanised Hindi ("do" is left out: it collides with English)
addNums('ek:1 teen:3 chaar:4 paanch:5 panch:5 chhe:6 saat:7 aath:8 nau:9 das:10 bees:20');
addNums('एक:1 दो:2 तीन:3 चार:4 पांच:5 पाँच:5 छह:6 छः:6 छे:6 सात:7 आठ:8 नौ:9 दस:10 ग्यारह:11 बारह:12 पंद्रह:15 बीस:20 पच्चीस:25 तीस:30 चालीस:40 पचास:50 सौ:100');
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
function parseNum(t: string): { n: number; people: boolean } | null {
  if (/^\d+$/.test(t)) return { n: parseInt(t, 10), people: false };
  if (t in NUM) return { n: NUM[t], people: /^(iddaru|mugguru|naluguru)$/.test(t) };
  if (/[ఀ-౿]/.test(t)) {
    for (const [stem, n] of TE_STEMS) if (t.startsWith(stem)) return { n, people: true };
  }
  return null;
}

const PEOPLE = K('people|persons|person|members|survivors|rescued|trapped|stuck|stranded|safe|adults|villagers|residents|log|logon|mandi|लोग|व्यक्ति|आदमी|మంది');

// ---------- places ----------

const PLACE_TYPE = K('street|road|lane|colony|nagar|gali|galli|veedhi|chowk|bridge|basti|market|bazaar|puram|peta|junction|circle|गली|रोड|सड़क|स्ट्रीट|लेन|नगर|चौक|कॉलोनी|వీధి|రోడ్|లేన్|నగర్|కాలనీ|సెంటర్');
const STOP = K('near|at|in|on|the|from|to|is|of|a|an|and|this|that|no|not|our|my|पर|में|के|की|का|है|और|यह|वह|ఈ|ఆ');
const BLOCKED = K('blocked|block|closed|flooded|submerged|waterlogged|impassable|band|बंद|ब्लॉक|जाम|మూసుకు|మూసి|బ్లాక్');

const ALIASES = PLACES.flatMap((p) => p.aliases.map((a) => ({ place: p, toks: tokenize(a) }))).sort(
  (a, b) => b.toks.length - a.toks.length,
);

const titleCase = (s: string) => s.replace(/(^|\s)(\p{L})/gu, (_, sp, ch) => sp + ch.toUpperCase());

type PlaceHit = { start: number; end: number; name: string; blocked: boolean };

function findPlaces(t: string[]): PlaceHit[] {
  const hits: PlaceHit[] = [];
  const used = new Array(t.length).fill(false);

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
    if (used[i] || used[i - 1] || !tokHas(t[i], PLACE_TYPE)) continue;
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

const NEEDS: [Need, string[]][] = [
  ['medical', K('stretcher|doctor|ambulance|injur*|bleed*|medicine*|medical|hurt|fracture*|unconscious|wound*|davai|dawa|ghayal|स्ट्रेचर|डॉक्टर|एम्बुलेंस|एंबुलेंस|घायल|दवा|खून|बेहोश|స్ట్రెచర్|డాక్టర్|అంబులెన్స్|గాయ|మందులు|వైద్య|రక్త|స్పృహ')],
  ['food', K('food|khana|meal*|hungry|tindi|खाना|खाने|भोजन|भूख|ఆహార|భోజన|అన్నం|ఆకలి')],
  ['water', K('water|pani|paani|neellu|पानी|నీళ్ల|నీరు|మంచినీ')],
  ['boat', K('boat*|naav|नाव|పడవ|బోటు')],
  ['rescue', K('trapped|stuck|stranded|evacuat*|fanse|phanse|फंसे|फँसे|फंसा|फँसा|చిక్కుకు')],
  ['shelter', K('shelter|tent*|blanket*|आश्रय|कंबल|ఆశ్రయ|దుప్పట్ల')],
];

const CRITICAL = K('unconscious|not breathing|bleed*|drown*|critical|dying|heart attack|serious|severe*|बेहोश|खून|डूब|गंभीर|सांस|స్పృహ|రక్త|సీరియస్|ఊపిరి|విషమ');
const HIGH = K('trapped|stuck|stranded|urgent*|emergency|immediately|quick*|elderly|child*|kid*|baby|infant|pregnant|injur*|stretcher|rising|roof*|jaldi|जल्दी|फंसे|फँसे|बुजुर्ग|बच्च|गर्भवती|घायल|तुरंत|स्ट्रेचर|త్వరగా|చిక్కుకు|వృద్ధ|పిల్లల|గర్భ|వెంటనే|స్ట్రెచర్');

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

type Analysis = { fields: Fields; places: PlaceHit[]; firstNumber: number | null; level: Urgency | null };

function analyse(text: string): Analysis {
  const t = tokenize(text);
  const places = findPlaces(t);
  const inPlace = (i: number) => places.some((p) => i >= p.start && i <= p.end);

  // people: prefer a number followed by a people word ("six rescued", "छह लोगों"),
  // so "one elderly woman" does not win over "six rescued"
  let people: number | null = null;
  let firstNumber: number | null = null;
  for (let i = 0; i < t.length; i++) {
    if (inPlace(i)) continue;
    const num = parseNum(t[i]);
    if (!num) continue;
    firstNumber ??= num.n;
    if (num.people || [t[i + 1], t[i + 2]].some((x) => x && tokHas(x, PEOPLE))) {
      people = num.n;
      break;
    }
  }
  people ??= firstNumber;

  let norm = ` ${t.join(' ')} `;
  for (const re of FLOOD_WATER) norm = norm.replace(re, ' rising ');

  const needs = NEEDS.filter(([, kws]) => textHas(norm, kws)).map(([n]) => n);
  const urgency: Urgency = textHas(norm, CRITICAL) ? 'critical' : textHas(norm, HIGH) ? 'high' : needs.length ? 'medium' : 'low';
  const level = LEVELS.find(([, kws]) => textHas(norm, kws))?.[0] ?? null;

  const landmark = (places.find((p) => !p.blocked) ?? places[0])?.name ?? null;
  const blocked = [...new Set(places.filter((p) => p.blocked && p.name !== landmark).map((p) => p.name))];

  return { fields: { landmark, people, needs, blocked, urgency }, places, firstNumber, level };
}

export const extract = (text: string): Fields => analyse(text).fields;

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
  ['people', K('people|count|number|persons|लोग|संख्या|మంది|సంఖ్య')],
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
  const norm = ` ${tokenize(text).join(' ')} `;
  const none = textHas(norm, NONE);
  const patch: Partial<Fields> = {};

  if (target === 'landmark') {
    const spoken = titleCase(tokenize(text).join(' '));
    if (a.places[0] || spoken) patch.landmark = a.places[0]?.name ?? spoken;
  } else if (target === 'people') {
    if (a.firstNumber != null) patch.people = a.firstNumber;
  } else if (target === 'needs') {
    if (a.fields.needs.length || none) patch.needs = a.fields.needs;
  } else if (target === 'blocked') {
    if (a.places.length || none) patch.blocked = [...new Set(a.places.map((p) => p.name))];
  } else if (target === 'urgency') {
    if (a.level) patch.urgency = a.level;
  } else {
    // "no, eight people" / "no, it is market road"
    if (a.places.some((p) => !p.blocked)) patch.landmark = a.fields.landmark;
    if (a.fields.people != null) patch.people = a.fields.people;
    if (a.fields.needs.length) patch.needs = a.fields.needs;
    if (a.fields.blocked.length) patch.blocked = a.fields.blocked;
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
