// Everything the app says aloud or shows on the phone, in English, Hindi and Telugu.
import type { AckStatus, FieldKey, Fields, Lang, Need, Urgency } from './types';

export const LANG_NAME: Record<Lang, string> = { te: 'తెలుగు', hi: 'हिंदी', en: 'English' };

export const NEED_LABEL: Record<Lang, Record<Need, string>> = {
  en: { rescue: 'rescue', medical: 'medical help', ambulance: 'ambulance', stretcher: 'stretcher', wheelchair: 'wheelchair', medicine: 'medicine', oxygen: 'oxygen', food: 'food', water: 'water', boat: 'boat', shelter: 'shelter', blankets: 'blankets', fire: 'fire crew', airlift: 'airlift', security: 'security', crowd: 'crowd control', repair: 'repair' },
  hi: { rescue: 'बचाव', medical: 'मेडिकल मदद', ambulance: 'एम्बुलेंस', stretcher: 'स्ट्रेचर', wheelchair: 'व्हीलचेयर', medicine: 'दवा', oxygen: 'ऑक्सीजन', food: 'खाना', water: 'पानी', boat: 'नाव', shelter: 'आश्रय', blankets: 'कंबल', fire: 'दमकल', airlift: 'हेलीकॉप्टर', security: 'सुरक्षा', crowd: 'भीड़ नियंत्रण', repair: 'मरम्मत' },
  te: { rescue: 'రక్షణ', medical: 'వైద్యం', ambulance: 'అంబులెన్స్', stretcher: 'స్ట్రెచర్', wheelchair: 'వీల్ చైర్', medicine: 'మందులు', oxygen: 'ఆక్సిజన్', food: 'ఆహారం', water: 'నీళ్లు', boat: 'పడవ', shelter: 'ఆశ్రయం', blankets: 'దుప్పట్లు', fire: 'అగ్నిమాపక దళం', airlift: 'హెలికాప్టర్', security: 'భద్రత', crowd: 'రద్దీ నియంత్రణ', repair: 'మరమ్మతు' },
};

export const NEED_ICON: Record<Need, string> = {
  rescue: '🆘', medical: '🩺', ambulance: '🚑', stretcher: '🛏', wheelchair: '♿', medicine: '💊', oxygen: '🫁',
  food: '🍱', water: '💧', boat: '🚤', shelter: '⛺', blankets: '🧣', fire: '🔥', airlift: '🚁',
  security: '🛡', crowd: '👥', repair: '🔧',
};

const UNIT: Partial<Record<Need, Record<Lang, string>>> = {
  water: { en: 'litres', hi: 'लीटर', te: 'లీటర్లు' },
  food: { en: 'packets', hi: 'पैकेट', te: 'ప్యాకెట్లు' },
};

/** "water 10 litres", "stretcher ×2", "food" */
export function needText(need: Need, qty: number | undefined, lang: Lang): string {
  const label = NEED_LABEL[lang][need];
  if (qty == null) return label;
  const unit = UNIT[need]?.[lang];
  return unit ? `${label} ${qty} ${unit}` : `${label} ×${qty}`;
}

export const URGENCY_LABEL: Record<Lang, Record<Urgency, string>> = {
  en: { critical: 'critical', high: 'high', medium: 'medium', low: 'low' },
  hi: { critical: 'गंभीर', high: 'ज़्यादा', medium: 'मध्यम', low: 'कम' },
  te: { critical: 'సీరియస్', high: 'ఎక్కువ', medium: 'మధ్యస్థం', low: 'తక్కువ' },
};

export const FIELD_LABEL: Record<Lang, Record<FieldKey, string>> = {
  en: { landmark: 'Place', people: 'People', needs: 'Needs', blocked: 'Blocked routes', urgency: 'Urgency' },
  hi: { landmark: 'जगह', people: 'लोग', needs: 'ज़रूरत', blocked: 'बंद रास्ते', urgency: 'स्थिति' },
  te: { landmark: 'స్థలం', people: 'మంది', needs: 'అవసరాలు', blocked: 'మూసుకుపోయిన దారులు', urgency: 'అత్యవసర స్థాయి' },
};

const NOT_HEARD: Record<Lang, string> = { en: 'not said', hi: 'नहीं बताया', te: 'చెప్పలేదు' };
const NOTHING: Record<Lang, string> = { en: 'none', hi: 'कुछ नहीं', te: 'ఏమీ లేవు' };
const HERE: Record<Lang, string> = { en: 'my GPS position', hi: 'मेरी GPS जगह', te: 'నా GPS స్థానం' };

/** One field as display text. `hasGps`: the phone's position will be sent, so no place name is needed. */
export function fieldText(f: Fields, key: FieldKey, lang: Lang, hasGps = false): string {
  switch (key) {
    case 'landmark':
      return f.landmark ?? (hasGps ? HERE[lang] : NOT_HEARD[lang]);
    case 'people': {
      const parts: string[] = [];
      if (f.people != null) parts.push({ en: `${f.people} people`, hi: `${f.people} लोग`, te: `${f.people} మంది` }[lang]);
      if (f.families != null) parts.push({ en: `${f.families} families`, hi: `${f.families} परिवार`, te: `${f.families} కుటుంబాలు` }[lang]);
      if (f.critical != null) parts.push({ en: `${f.critical} critical`, hi: `${f.critical} गंभीर`, te: `${f.critical} సీరియస్` }[lang]);
      return parts.join(', ') || NOT_HEARD[lang];
    }
    case 'needs':
      return f.needs.map((n) => needText(n, f.qty[n], lang)).join(', ') || NOTHING[lang];
    case 'blocked':
      return f.blocked.join(', ') || NOTHING[lang];
    case 'urgency':
      return URGENCY_LABEL[lang][f.urgency];
  }
}

const ASK_CONFIRM: Record<Lang, string> = {
  en: 'Is this correct? Say yes or no.',
  hi: 'क्या यह सही है? हाँ या नहीं बोलिए.',
  te: 'ఇది సరైనదేనా? అవును లేదా కాదు అని చెప్పండి.',
};

/** The read-back spoken before a report is sent. */
export function readback(f: Fields, lang: Lang, hasGps = false): string {
  const keys: FieldKey[] = ['landmark', 'people', 'needs', 'blocked', 'urgency'];
  const parts = keys
    .filter((k) => k !== 'blocked' || f.blocked.length)
    .map((k) => `${FIELD_LABEL[lang][k]}: ${fieldText(f, k, lang, hasGps)}.`);
  return `${parts.join(' ')} ${ASK_CONFIRM[lang]}`;
}

/** After a correction: say only what changed, then ask again. */
export function changed(f: Fields, keys: FieldKey[], lang: Lang): string {
  const head = { en: 'Changed.', hi: 'बदल दिया.', te: 'మార్చాను.' }[lang];
  return `${head} ${keys.map((k) => `${FIELD_LABEL[lang][k]}: ${fieldText(f, k, lang)}.`).join(' ')} ${ASK_CONFIRM[lang]}`;
}

export const SAY = {
  hold: { en: 'Hold and speak', hi: 'दबाकर बोलिए', te: 'నొక్కి పట్టుకుని మాట్లాడండి' },
  whichWrong: {
    en: 'What is wrong? Say place, people, needs, blocked routes or urgency. Or just say the correct value.',
    hi: 'क्या गलत है? जगह, लोग, ज़रूरत, बंद रास्ते या स्थिति बोलिए. या सीधे सही बात बोलिए.',
    te: 'ఏది తప్పు? స్థలం, మంది, అవసరాలు, దారులు లేదా స్థాయి అని చెప్పండి. లేదా సరైన వివరం చెప్పండి.',
  },
  yesOrNo: { en: 'Please say yes or no.', hi: 'कृपया हाँ या नहीं बोलिए.', te: 'దయచేసి అవును లేదా కాదు అని చెప్పండి.' },
  sent: { en: 'Report sent.', hi: 'रिपोर्ट भेज दी गई.', te: 'రిపోర్ట్ పంపబడింది.' },
  talkSent: { en: 'Message sent to the channel.', hi: 'संदेश चैनल पर भेज दिया.', te: 'సందేశం ఛానెల్‌కు పంపబడింది.' },
  savedOffline: {
    en: 'No network. Saved on this phone. It will be sent when the network returns.',
    hi: 'नेटवर्क नहीं है. फ़ोन में सेव है. नेटवर्क आते ही भेज दी जाएगी.',
    te: 'నెట్‌వర్క్ లేదు. ఫోన్‌లో సేవ్ అయింది. నెట్‌వర్క్ రాగానే పంపబడుతుంది.',
  },
  victimHint: {
    en: 'Hold the button. Say where you are and what you need.',
    hi: 'बटन दबाकर रखिए. बताइए आप कहां हैं और क्या चाहिए.',
    te: 'బటన్ నొక్కి పట్టుకోండి. మీరు ఎక్కడ ఉన్నారో, ఏమి కావాలో చెప్పండి.',
  },
  helpComing: {
    en: 'Your request has reached the command centre.',
    hi: 'आपकी बात कमांड सेंटर तक पहुंच गई है.',
    te: 'మీ సమాచారం కమాండ్ సెంటర్‌కు చేరింది.',
  },
} satisfies Record<string, Record<Lang, string>>;

export const sayCorrect = (key: FieldKey, lang: Lang) =>
  ({
    en: `Say the correct ${FIELD_LABEL.en[key].toLowerCase()}.`,
    hi: `सही ${FIELD_LABEL.hi[key]} बोलिए.`,
    te: `సరైన ${FIELD_LABEL.te[key]} చెప్పండి.`,
  })[lang];

export const ACK_LABEL: Record<Lang, Record<AckStatus, string>> = {
  en: { dispatched: 'Dispatched', received: 'Received', 'on the way': 'On the way', reached: 'Reached', done: 'Done' },
  hi: { dispatched: 'भेजा गया', received: 'मिल गया', 'on the way': 'रास्ते में', reached: 'पहुंच गए', done: 'हो गया' },
  te: { dispatched: 'పంపబడింది', received: 'అందింది', 'on the way': 'దారిలో ఉన్నాం', reached: 'చేరుకున్నాం', done: 'పూర్తయింది' },
};

/** The dispatch instruction a unit hears. */
export function dispatchText(f: Fields, lang: Lang): string {
  const place = f.landmark ?? { en: 'the marked position', hi: 'नक्शे पर दी गई जगह', te: 'మ్యాప్‌లో చూపిన స్థలం' }[lang];
  const who = fieldText(f, 'people', lang);
  const people = f.people != null || f.families != null || f.critical != null ? ` ${who}.` : '';
  const needs = f.needs.map((n) => needText(n, f.qty[n], lang)).join(', ');
  const blocked = f.blocked.join(', ');
  if (lang === 'hi')
    return `नया काम. ${place} पहुंचिए.${people}${needs ? ` ज़रूरत: ${needs}.` : ''}${blocked ? ` ${blocked} बंद है, वहां से मत जाइए.` : ''} मिल गया बोलिए.`;
  if (lang === 'te')
    return `కొత్త పని. ${place} కు వెళ్లండి.${people}${needs ? ` అవసరాలు: ${needs}.` : ''}${blocked ? ` ${blocked} మూసుకుపోయింది, ఆ దారిలో వెళ్లకండి.` : ''} అందింది అని చెప్పండి.`;
  return `New task. Go to ${place}.${people}${needs ? ` Needs: ${needs}.` : ''}${blocked ? ` Avoid ${blocked}, it is blocked.` : ''} Say received.`;
}
