// Everything the app says aloud, in English, Hindi and Telugu.
import type { AckStatus, FieldKey, Fields, Lang, Need, Urgency } from './types';

export const LANG_NAME: Record<Lang, string> = { te: 'తెలుగు', hi: 'हिंदी', en: 'English' };

export const NEED_LABEL: Record<Lang, Record<Need, string>> = {
  en: { medical: 'medical', food: 'food', water: 'water', boat: 'boat', rescue: 'rescue', shelter: 'shelter' },
  hi: { medical: 'मेडिकल मदद', food: 'खाना', water: 'पानी', boat: 'नाव', rescue: 'बचाव', shelter: 'आश्रय' },
  te: { medical: 'వైద్యం', food: 'ఆహారం', water: 'నీళ్లు', boat: 'పడవ', rescue: 'రక్షణ', shelter: 'ఆశ్రయం' },
};

export const URGENCY_LABEL: Record<Lang, Record<Urgency, string>> = {
  en: { critical: 'critical', high: 'high', medium: 'medium', low: 'low' },
  hi: { critical: 'गंभीर', high: 'ज़्यादा', medium: 'मध्यम', low: 'कम' },
  te: { critical: 'సీరియస్', high: 'ఎక్కువ', medium: 'మధ్యస్థం', low: 'తక్కువ' },
};

export const FIELD_LABEL: Record<Lang, Record<FieldKey, string>> = {
  en: { landmark: 'Place', people: 'People', needs: 'Needs', blocked: 'Blocked lanes', urgency: 'Urgency' },
  hi: { landmark: 'जगह', people: 'लोग', needs: 'ज़रूरत', blocked: 'बंद रास्ते', urgency: 'स्थिति' },
  te: { landmark: 'స్థలం', people: 'మంది', needs: 'అవసరాలు', blocked: 'మూసుకుపోయిన దారులు', urgency: 'అత్యవసర స్థాయి' },
};

const NOT_HEARD: Record<Lang, string> = { en: 'not heard', hi: 'नहीं सुना', te: 'వినపడలేదు' };
const NOTHING: Record<Lang, string> = { en: 'none', hi: 'कुछ नहीं', te: 'ఏమీ లేవు' };

/** One field as display text. */
export function fieldText(f: Fields, key: FieldKey, lang: Lang): string {
  switch (key) {
    case 'landmark':
      return f.landmark ?? NOT_HEARD[lang];
    case 'people':
      return f.people != null ? String(f.people) : NOT_HEARD[lang];
    case 'needs':
      return f.needs.map((n) => NEED_LABEL[lang][n]).join(', ') || NOTHING[lang];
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
export function readback(f: Fields, lang: Lang): string {
  const keys: FieldKey[] = ['landmark', 'people', 'needs', 'blocked', 'urgency'];
  const parts = keys
    .filter((k) => k !== 'blocked' || f.blocked.length)
    .map((k) => `${FIELD_LABEL[lang][k]}: ${fieldText(f, k, lang)}.`);
  return `${parts.join(' ')} ${ASK_CONFIRM[lang]}`;
}

/** After a correction: say only what changed, then ask again. */
export function changed(f: Fields, keys: FieldKey[], lang: Lang): string {
  const head = { en: 'Changed.', hi: 'बदल दिया.', te: 'మార్చాను.' }[lang];
  return `${head} ${keys.map((k) => `${FIELD_LABEL[lang][k]}: ${fieldText(f, k, lang)}.`).join(' ')} ${ASK_CONFIRM[lang]}`;
}

export const SAY = {
  hold: {
    en: 'Hold the button and speak',
    hi: 'बटन दबाकर बोलिए',
    te: 'బటన్ నొక్కి పట్టుకుని మాట్లాడండి',
  },
  whichWrong: {
    en: 'What is wrong? Say place, people, needs, blocked lanes or urgency. Or just say the correct value.',
    hi: 'क्या गलत है? जगह, लोग, ज़रूरत, बंद रास्ते या स्थिति बोलिए. या सीधे सही बात बोलिए.',
    te: 'ఏది తప్పు? స్థలం, మంది, అవసరాలు, దారులు లేదా స్థాయి అని చెప్పండి. లేదా సరైన వివరం చెప్పండి.',
  },
  yesOrNo: {
    en: 'Please say yes or no.',
    hi: 'कृपया हाँ या नहीं बोलिए.',
    te: 'దయచేసి అవును లేదా కాదు అని చెప్పండి.',
  },
  sent: {
    en: 'Report sent.',
    hi: 'रिपोर्ट भेज दी गई.',
    te: 'రిపోర్ట్ పంపబడింది.',
  },
  savedOffline: {
    en: 'No network. Report saved on this phone. It will be sent when the network returns.',
    hi: 'नेटवर्क नहीं है. रिपोर्ट फ़ोन में सेव है. नेटवर्क आते ही भेज दी जाएगी.',
    te: 'నెట్‌వర్క్ లేదు. రిపోర్ట్ ఫోన్‌లో సేవ్ అయింది. నెట్‌వర్క్ రాగానే పంపబడుతుంది.',
  },
  notUnderstood: {
    en: 'Sorry, I did not catch that. Say received, on the way, reached or done.',
    hi: 'समझ नहीं आया. मिल गया, रास्ते में, पहुंच गए या हो गया बोलिए.',
    te: 'అర్థం కాలేదు. అందింది, దారిలో ఉన్నాం, చేరుకున్నాం లేదా పూర్తయింది అని చెప్పండి.',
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

/** The dispatch instruction a team hears. */
export function dispatchText(f: Fields, lang: Lang): string {
  const place = f.landmark ?? { en: 'unknown location', hi: 'अज्ञात जगह', te: 'తెలియని స్థలం' }[lang];
  const needs = f.needs.map((n) => NEED_LABEL[lang][n]).join(', ');
  const blocked = f.blocked.join(', ');
  if (lang === 'hi')
    return `नया काम. ${place} पहुंचिए.${f.people != null ? ` ${f.people} लोग.` : ''}${needs ? ` ज़रूरत: ${needs}.` : ''}${blocked ? ` ${blocked} बंद है, वहां से मत जाइए.` : ''} मिल गया बोलिए.`;
  if (lang === 'te')
    return `కొత్త పని. ${place} కు వెళ్లండి.${f.people != null ? ` ${f.people} మంది.` : ''}${needs ? ` అవసరాలు: ${needs}.` : ''}${blocked ? ` ${blocked} మూసుకుపోయింది, ఆ దారిలో వెళ్లకండి.` : ''} అందింది అని చెప్పండి.`;
  return `New task. Go to ${place}.${f.people != null ? ` ${f.people} people.` : ''}${needs ? ` Needs: ${needs}.` : ''}${blocked ? ` Avoid ${blocked}, it is blocked.` : ''} Say received.`;
}
