'use client';
// Phone client. Join an operation with its code, then:
//  - responder: speak (hold / live / manual), hear the channel and dispatches, reply
//  - resident:  say where you are and what you need, see help coming
import { useCallback, useEffect, useRef, useState } from 'react';
import { understandText, useOp, useVoiceStatus } from '@/lib/client';
import { ackFromSpeech, correction, detectField, EMPTY_FIELDS, extract, intentOf, yesNo } from '@/lib/extract';
import { ACK_LABEL, FIELD_LABEL, LANG_NAME, NEED_LABEL, SAY, changed, dispatchText, fieldText, readback, sayCorrect } from '@/lib/phrases';
import { isSpeaking, listen, setAnyLanguage, speak, stopSpeaking, sttSupported, type Listening } from '@/lib/speech';
import { NEEDS, type AckStatus, type FieldKey, type Fields, type Lang, type LatLng, type Need, type OpSummary, type Role, type SayInput, type Snapshot, type Urgency } from '@/lib/types';

const LANGS: Lang[] = ['te', 'hi', 'en'];
const FIELD_KEYS: FieldKey[] = ['landmark', 'people', 'needs', 'blocked', 'urgency'];
const T = (lang: Lang, en: string, hi: string, te: string) => ({ en, hi, te })[lang];

type Session = { code: string; name: string; role: Role; unitId: string | null };

// ---------- offline outbox ----------
// Whatever is said is written to the phone first and removed only when the
// server has it. The server ignores a clientId it has already stored.

type Queued = { code: string; say: SayInput };
const OUTBOX = 'rescueos.outbox2';
const readOutbox = (): Queued[] => {
  try {
    return JSON.parse(localStorage.getItem(OUTBOX) ?? '[]');
  } catch {
    return [];
  }
};
const writeOutbox = (q: Queued[]) => localStorage.setItem(OUTBOX, JSON.stringify(q));

let flushing = false;
async function flushOutbox(): Promise<number> {
  if (flushing) return readOutbox().length;
  flushing = true;
  try {
    for (const item of readOutbox()) {
      try {
        const res = await fetch(`/api/ops/${item.code}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ type: 'say', ...item.say }),
        });
        if (res.status >= 500) break; // server trouble: keep it, retry later
      } catch {
        break; // no network: keep it, retry later
      }
      writeOutbox(readOutbox().filter((x) => x.say.clientId !== item.say.clientId));
    }
  } finally {
    flushing = false;
  }
  return readOutbox().length;
}

// ---------- GPS ----------

function useGps() {
  const [pos, setPos] = useState<LatLng | null>(null);
  useEffect(() => {
    if (!navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (p) => setPos({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setPos(null),
      { enableHighAccuracy: true, maximumAge: 10_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);
  return pos;
}

// ---------- hold-to-talk ----------

function useTalk(lang: Lang, onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [micError, setMicError] = useState('');
  const session = useRef<Listening | null>(null);
  const cb = useRef(onText);
  useEffect(() => {
    cb.current = onText;
  });

  const begin = useCallback(
    (hold: boolean, live = false) => {
      session.current?.cancel();
      session.current = null;
      if (!sttSupported()) return;
      setInterim('');
      setMicError('');
      setListening(true);
      const s: Listening = listen(lang, {
        hold,
        onInterim: setInterim,
        onError: setMicError,
        onSegment: live ? (text) => { setInterim(''); cb.current(text); } : undefined,
        onDone: (text) => {
          if (session.current === s) {
            session.current = null;
            setListening(false);
          }
          setInterim('');
          if (text) cb.current(text);
        },
      });
      session.current = s;
    },
    [lang],
  );

  const cancel = useCallback(() => {
    session.current?.cancel();
    session.current = null;
    setListening(false);
    setInterim('');
  }, []);

  useEffect(() => cancel, [cancel]);

  return {
    listening,
    interim,
    micError,
    holdStart: () => {
      stopSpeaking();
      begin(true);
    },
    holdEnd: () => session.current?.stop(),
    autoListen: () => begin(false),
    liveStart: () => begin(true, true),
    cancel,
  };
}
type Talk = ReturnType<typeof useTalk>;

/** Say what actually went wrong: the microphone, or the speech service. */
function micMessage(code: string, lang: Lang) {
  if (code === 'not-allowed' || code === 'service-not-allowed')
    return T(lang,
      'This page is not allowed to use the microphone. Open the site settings in your browser (the lock icon by the address), allow Microphone, and reload. Or type below.',
      'इस पेज को माइक की अनुमति नहीं है. ब्राउज़र की साइट सेटिंग (पते के पास ताला) में माइक्रोफ़ोन चालू करें और पेज दोबारा खोलें. या नीचे लिखिए.',
      'ఈ పేజీకి మైక్ అనుమతి లేదు. బ్రౌజర్ సైట్ సెట్టింగ్స్‌లో (అడ్రస్ పక్కన తాళం గుర్తు) మైక్రోఫోన్ అనుమతించి పేజీ రీలోడ్ చేయండి. లేదా కింద టైప్ చేయండి.');
  if (code === 'audio-capture')
    return T(lang, 'No microphone was found on this device. Type below instead.', 'इस डिवाइस पर माइक नहीं मिला. नीचे लिखिए.', 'ఈ పరికరంలో మైక్ దొరకలేదు. కింద టైప్ చేయండి.');
  return T(lang,
    'Your voice was recorded, but it could not be turned into text just now. Please say it again, or type below.',
    'आवाज़ रिकॉर्ड हुई, पर अभी टेक्स्ट में नहीं बदल पाई. कृपया दोबारा बोलिए या नीचे लिखिए.',
    'మీ మాట రికార్డ్ అయింది, కానీ ఇప్పుడు టెక్స్ట్‌గా మారలేదు. దయచేసి మళ్లీ చెప్పండి లేదా కింద టైప్ చేయండి.');
}

function TalkButton({ talk, label }: { talk: Talk; label: string }) {
  return (
    <button
      className={`talk ${talk.listening ? 'live' : ''}`}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        talk.holdStart();
      }}
      onPointerUp={talk.holdEnd}
      onPointerCancel={talk.holdEnd}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg className="mic" viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
      <span>{talk.listening ? '● ● ●' : label}</span>
    </button>
  );
}

function TypeBox({ onText, placeholder }: { onText: (t: string) => void; placeholder: string }) {
  const [typed, setTyped] = useState('');
  return (
    <form
      className="typed"
      onSubmit={(e) => {
        e.preventDefault();
        if (typed.trim()) onText(typed.trim());
        setTyped('');
      }}
    >
      <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={placeholder} aria-label="Type instead of speaking" />
      <button className="btn">Go</button>
    </form>
  );
}

// ---------- page ----------

export default function Mobile() {
  const [lang, setLang] = useState<Lang>('en');
  const [session, setSession] = useState<Session | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [canListen, setCanListen] = useState(true);
  const voice = useVoiceStatus(); // null until the server answers
  const [anyLang, setAnyLang] = useState(false); // speak any language; Sarvam detects it

  useEffect(() => {
    const savedLang = localStorage.getItem('rescueos.lang') as Lang | null;
    if (savedLang && LANGS.includes(savedLang)) setLang(savedLang);
    try {
      const saved = JSON.parse(localStorage.getItem('rescueos.session') ?? 'null') as Session | null;
      const urlCode = new URLSearchParams(window.location.search).get('code')?.toUpperCase();
      if (saved && (!urlCode || urlCode === saved.code)) setSession(saved);
    } catch { /* start fresh */ }
    window.speechSynthesis?.getVoices(); // start loading the voice list
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (voice !== null) setCanListen(sttSupported());
  }, [voice]);

  const pickLang = (l: Lang) => {
    setLang(l);
    setAnyLang(false);
    setAnyLanguage(false);
    localStorage.setItem('rescueos.lang', l);
  };
  // Any language: the screen and read-back stay in English, speech can be in any language Sarvam detects
  const pickAny = () => {
    setLang('en');
    setAnyLang(true);
    setAnyLanguage(true);
  };
  const save = (s: Session | null) => {
    setSession(s);
    if (s) localStorage.setItem('rescueos.session', JSON.stringify(s));
    else localStorage.removeItem('rescueos.session');
  };

  if (!loaded || voice === null) return <main className="m" />;

  return (
    <main className="m">
      <header className="m-top">
        <div className="brand">VoiceLink<span>OS</span></div>
        <div className="seg">
          {LANGS.map((l) => (
            <button key={l} className={l === lang && !anyLang ? 'on' : ''} onClick={() => pickLang(l)}>{LANG_NAME[l]}</button>
          ))}
          {voice && <button className={anyLang ? 'on' : ''} onClick={pickAny} title="Speak in any language; it is detected automatically">Any</button>}
        </div>
      </header>
      <p className={`voice ${voice ? 'on' : ''}`}>
        {voice === null ? '' : voice
          ? anyLang ? 'Any language: speak, and Sarvam AI detects it' : 'Voice and understanding by Sarvam AI'
          : 'Sarvam key not set — using this phone\'s built-in speech and keyword rules'}
      </p>
      {!canListen && (
        <p className="warn">This browser has no speech recognition. Use Chrome on Android or Safari on iPhone, or type in the box at the bottom.</p>
      )}
      {session ? (
        <Joined key={`${session.code}-${lang}-${anyLang}`} session={session} lang={lang} save={save} />
      ) : (
        <Join lang={lang} onJoin={save} />
      )}
    </main>
  );
}

// ---------- join ----------

function Join({ lang, onJoin }: { lang: Lang; onJoin: (s: Session) => void }) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('responder');
  const [error, setError] = useState('');
  const [near, setNear] = useState<OpSummary[]>([]);
  const pos = useGps();

  // inside a rescue zone? offer that rescue without asking for a code
  useEffect(() => {
    if (!pos) return;
    fetch('/api/near', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(pos) })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: OpSummary[]) => {
        setNear(list);
        setCode((c) => c || list[0]?.code || '');
      })
      .catch(() => {});
  }, [pos]);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('code')) setCode(q.get('code')!.toUpperCase());
    if (q.get('role') === 'victim') setRole('victim');
    if (q.get('role') === 'volunteer') setRole('volunteer');
  }, []);

  const join = async () => {
    setError('');
    const c = code.trim().toUpperCase();
    if (!c) return setError(T(lang, 'Enter the operation code.', 'ऑपरेशन कोड डालिए.', 'ఆపరేషన్ కోడ్ నమోదు చేయండి.'));
    try {
      const res = await fetch(`/api/ops/${c}`, { cache: 'no-store' });
      if (!res.ok) return setError(T(lang, 'No operation with this code.', 'इस कोड का कोई ऑपरेशन नहीं है.', 'ఈ కోడ్‌తో ఆపరేషన్ లేదు.'));
    } catch {
      return setError(T(lang, 'Cannot reach the command centre.', 'कमांड सेंटर से संपर्क नहीं हो रहा.', 'కమాండ్ సెంటర్‌ను చేరుకోలేకపోతున్నాం.'));
    }
    const fallback = `${role === 'victim' ? 'Resident' : role === 'volunteer' ? 'Volunteer' : 'Responder'} ${Math.floor(Math.random() * 900 + 100)}`;
    onJoin({ code: c, name: name.trim() || fallback, role, unitId: null });
  };

  return (
    <div className="joinbox">
      <h1>{T(lang, 'Join your team', 'अपनी टीम से जुड़िए', 'మీ బృందంలో చేరండి')}</h1>
      <p className="heard">{T(lang, 'Your phone works as a walkie-talkie, alongside the real ones. Speak, and the command centre sees it.', 'आपका फ़ोन असली वॉकी-टॉकी के साथ वॉकी-टॉकी की तरह काम करता है. बोलिए, कमांड सेंटर तक पहुंच जाएगा.', 'మీ ఫోన్ అసలు వాకీ-టాకీలతో పాటు వాకీ-టాకీలా పనిచేస్తుంది. మాట్లాడండి, కమాండ్ సెంటర్‌కు చేరుతుంది.')}</p>
      <div className="seg wide">
        <button className={role === 'responder' ? 'on' : ''} onClick={() => setRole('responder')}>{T(lang, 'Responder', 'बचाव दल', 'రెస్క్యూ బృందం')}</button>
        <button className={role === 'volunteer' ? 'on' : ''} onClick={() => setRole('volunteer')}>{T(lang, 'Volunteer', 'स्वयंसेवक', 'వాలంటీర్')}</button>
        <button className={role === 'victim' ? 'on' : ''} onClick={() => setRole('victim')}>{T(lang, 'I need help', 'मुझे मदद चाहिए', 'నాకు సహాయం కావాలి')}</button>
      </div>
      {near.length > 0 && (
        <div className="nearby">
          <h3>{T(lang, 'Active rescue in your area', 'आपके इलाके में चल रहा बचाव', 'మీ ప్రాంతంలో జరుగుతున్న రెస్క్యూ')}</h3>
          {near.map((o) => (
            <button key={o.code} className={o.code === code ? 'on' : ''} onClick={() => setCode(o.code)}>
              <span className="grow">{o.name}<br /><small>{T(lang, 'You are inside this rescue zone', 'आप इस बचाव क्षेत्र के अंदर हैं', 'మీరు ఈ రెస్క్యూ జోన్‌లో ఉన్నారు')}</small></span>
              <span className="code">{o.code}</span>
            </button>
          ))}
        </div>
      )}
      <label>
        {T(lang, 'Operation code', 'ऑपरेशन कोड', 'ఆపరేషన్ కోడ్')}
        <input className="codein" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={4} placeholder="ABCD" autoCapitalize="characters" autoComplete="off" />
      </label>
      <label>
        {T(lang, 'Your name', 'आपका नाम', 'మీ పేరు')}
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={T(lang, 'optional', 'ज़रूरी नहीं', 'ఐచ్ఛికం')} />
      </label>
      {error && <p className="warn">{error}</p>}
      <button className="bigbtn" onClick={join}>{T(lang, 'Join', 'जुड़िए', 'చేరండి')}</button>
    </div>
  );
}

// ---------- joined ----------

function Joined({ session, lang, save }: { session: Session; lang: Lang; save: (s: Session | null) => void }) {
  const pos = useGps();
  const posRef = useRef(pos);
  useEffect(() => {
    posRef.current = pos;
  });
  const { snap, status, refresh } = useOp(session.code, 1500, () => ({ name: session.name, role: session.role, unitId: session.unitId, pos: posRef.current }));
  const [pending, setPending] = useState(0);

  // sync the outbox whenever the network may be back
  useEffect(() => {
    const sync = () => flushOutbox().then(setPending);
    sync();
    const t = setInterval(() => readOutbox().length && sync(), 4000);
    window.addEventListener('online', sync);
    return () => {
      clearInterval(t);
      window.removeEventListener('online', sync);
      stopSpeaking();
    };
  }, []);

  /** Send something said. Saved on the phone first; returns how many are still waiting. */
  const send = async (kind: 'report' | 'talk', text: string, fields?: Fields, corrections?: string[]) => {
    const say: SayInput = {
      clientId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      from: session.name, role: session.role, unitId: session.unitId, text, lang, gps: posRef.current, kind, fields, corrections,
    };
    writeOutbox([...readOutbox(), { code: session.code, say }]);
    const left = await flushOutbox();
    setPending(left);
    refresh();
    return left;
  };

  const sendAck = async (status: AckStatus) => {
    if (!session.unitId) return;
    await fetch(`/api/ops/${session.code}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'ack', unitId: session.unitId, status, by: session.name }),
    }).catch(() => {});
    speak((l) => ACK_LABEL[l][status], lang);
    refresh();
  };

  if (status === 'missing')
    return (
      <div className="joinbox">
        <p className="warn">{T(lang, `Operation ${session.code} is no longer running.`, `ऑपरेशन ${session.code} अब नहीं चल रहा.`, `ఆపరేషన్ ${session.code} ఇప్పుడు నడవడం లేదు.`)}</p>
        <button className="bigbtn" onClick={() => save(null)}>{T(lang, 'Join another', 'दूसरे से जुड़िए', 'మరొకదానిలో చేరండి')}</button>
      </div>
    );

  return (
    <>
      <div className="opbar">
        <span className="code">{session.code}</span>
        <span className="grow">{snap?.name ?? '…'}</span>
        <span className={`gps ${pos ? 'ok' : ''}`}>{pos ? 'GPS on' : 'No GPS'}</span>
        <button className="btn small" onClick={() => save(null)}>{T(lang, 'Leave', 'छोड़िए', 'వదిలి వెళ్లు')}</button>
      </div>
      <p className="who">{session.name} · {session.role === 'victim' ? T(lang, 'Resident', 'निवासी', 'నివాసి') : session.role === 'volunteer' ? T(lang, 'Volunteer', 'स्वयंसेवक', 'వాలంటీర్') : T(lang, 'Responder', 'बचाव दल', 'రెస్క్యూ బృందం')}</p>
      {status === 'offline' && <p className="warn">{T(lang, 'No connection to the command centre. You can keep reporting; it will sync.', 'कमांड सेंटर से संपर्क नहीं. रिपोर्ट करते रहिए; बाद में भेज दी जाएगी.', 'కమాండ్ సెంటర్‌తో కనెక్షన్ లేదు. రిపోర్ట్ చేస్తూ ఉండండి; తర్వాత పంపబడుతుంది.')}</p>}
      {pending > 0 && <p className="warn">{pending} {T(lang, 'saved on this phone — will send when the network returns.', 'फ़ोन में सेव — नेटवर्क आते ही भेजे जाएंगे.', 'ఫోన్‌లో సేవ్ అయ్యాయి — నెట్‌వర్క్ రాగానే పంపబడతాయి.')}</p>}

      {session.role === 'victim' ? (
        <VictimView snap={snap} session={session} lang={lang} hasGps={!!pos} send={send} />
      ) : (
        <ResponderView snap={snap} session={session} lang={lang} hasGps={!!pos} send={send} sendAck={sendAck} setUnit={(unitId) => save({ ...session, unitId })} />
      )}
    </>
  );
}

type SendFn = (kind: 'report' | 'talk', text: string, fields?: Fields, corrections?: string[]) => Promise<number>;

// ---------- the voice loop: speak -> read-back -> yes/no -> send ----------

type Flow = {
  phase: 'idle' | 'review' | 'fixing' | 'sent';
  transcript: string;
  corrections: string[];
  fields: Fields | null;
  fixField: FieldKey | null;
  prompt: string;
};
const EMPTY: Flow = { phase: 'idle', transcript: '', corrections: [], fields: null, fixField: null, prompt: '' };

function VoiceFlow({
  lang, hasGps, send, hint, intercept, prepare, allowMessage,
}: {
  lang: Lang;
  hasGps: boolean;
  send: SendFn;
  hint: string;
  /** handle a fresh utterance elsewhere (a reply to a dispatch, channel talk); return what to show */
  intercept?: (text: string, report: boolean) => string | null;
  /** adjust freshly extracted fields before the read-back */
  prepare?: (f: Fields) => Fields;
  allowMessage?: boolean;
}) {
  const [flow, setFlow] = useState<Flow>(EMPTY);
  const ref = useRef<Flow>(EMPTY);
  const sayId = useRef(0);

  const set = (patch: Partial<Flow>) => {
    ref.current = { ...ref.current, ...patch };
    setFlow(ref.current);
  };

  // Speak a prompt; afterwards listen for the answer without a button press.
  const say = (make: (l: Lang) => string, thenListen: boolean) => {
    const id = ++sayId.current;
    set({ prompt: make(lang) });
    speak(make, lang, () => {
      const p = ref.current.phase;
      if (thenListen && id === sayId.current && (p === 'review' || p === 'fixing')) talk.autoListen();
    });
  };

  const submit = async (asMessage = false) => {
    const cur = ref.current;
    if (!cur.fields || cur.phase === 'sent') return;
    talk.cancel();
    set({ phase: 'sent', fixField: null });
    const left = asMessage ? await send('talk', cur.transcript) : await send('report', cur.transcript, cur.fields, cur.corrections);
    say((l) => (left ? SAY.savedOffline[l] : asMessage ? SAY.talkSent[l] : SAY.sent[l]), false);
  };

  const askWhich = () => {
    set({ phase: 'fixing', fixField: null });
    say((l) => SAY.whichWrong[l], true);
  };

  const fixOne = (key: FieldKey) => {
    talk.cancel();
    set({ phase: 'fixing', fixField: key });
    say((l) => sayCorrect(key, l), true);
  };

  const handle = (text: string) => {
    const cur = ref.current;

    // a fresh utterance: work out what it means, then read it back
    if (cur.phase === 'idle' || cur.phase === 'sent' || !cur.fields) {
      const id = ++sayId.current;
      set({ ...EMPTY, transcript: text, prompt: T(lang, 'Understanding…', 'समझ रहा है…', 'అర్థం చేసుకుంటోంది…') });
      understandText(text).then((u) => {
        if (id !== sayId.current) return; // something newer was said meanwhile
        const shown = intercept?.(text, u.isReport);
        if (shown != null) {
          set({ ...EMPTY, phase: 'sent', transcript: text, prompt: shown });
          return;
        }
        const fields = prepare ? prepare(u.fields) : u.fields;
        set({ phase: 'review', transcript: text, corrections: [], fields, fixField: null });
        say((l) => readback(fields, l, hasGps), true);
      });
      return;
    }

    const yn = cur.phase === 'review' ? yesNo(text) : null;
    if (yn === 'yes') {
      submit();
      return;
    }

    // a correction changes only the field it mentions; the rest stay as confirmed so far
    const target = cur.phase === 'fixing' ? cur.fixField : null;
    const patch = correction(text, target);
    const touched = new Set<FieldKey>();
    for (const k of Object.keys(patch)) touched.add(k === 'families' || k === 'critical' ? 'people' : k === 'qty' ? 'needs' : (k as FieldKey));
    if (touched.size) {
      const fields = { ...cur.fields, ...patch };
      set({ phase: 'review', fields, fixField: null, corrections: [...cur.corrections, text] });
      say((l) => changed(fields, [...touched], l), true);
      return;
    }

    if (target) {
      say((l) => sayCorrect(target, l), true);
    } else if (cur.phase === 'fixing' || yn === 'no') {
      const named = detectField(text);
      if (named) fixOne(named);
      else askWhich();
    } else {
      say((l) => SAY.yesOrNo[l], true);
    }
  };

  const talk = useTalk(lang, handle);

  const startOver = () => {
    sayId.current++;
    talk.cancel();
    stopSpeaking();
    set(EMPTY);
  };

  const { phase, fields } = flow;
  const reviewing = phase === 'review' || phase === 'fixing';

  return (
    <>
      {phase === 'idle' && !talk.listening && <p className="hint">{hint}</p>}
      {(talk.interim || flow.transcript) && <p className="heard">“{talk.interim || flow.transcript}”</p>}

      {fields && (
        <div className={`fields ${phase}`}>
          {FIELD_KEYS.map((k) => (
            <button key={k} className={`field ${flow.fixField === k ? 'wrong' : ''}`} disabled={!reviewing} onClick={() => fixOne(k)}>
              <span>{FIELD_LABEL[lang][k]}</span>
              <b>{fieldText(fields, k, lang, hasGps)}</b>
            </button>
          ))}
        </div>
      )}

      {flow.prompt && <p className={`prompt ${phase}`}>{phase === 'sent' ? '✓ ' : ''}{flow.prompt}</p>}

      {reviewing && (
        <>
          <div className="yn">
            <button className="yes" onClick={() => submit()}>✓ {T(lang, 'Yes, send', 'हाँ, भेजो', 'అవును, పంపు')}</button>
            <button className="no" onClick={() => { talk.cancel(); askWhich(); }}>✗ {T(lang, 'No', 'नहीं', 'కాదు')}</button>
          </div>
          <div className="row2">
            {allowMessage && <button className="btn small" onClick={() => submit(true)}>{T(lang, 'Send as a plain message', 'सादा संदेश भेजो', 'సాధారణ సందేశంగా పంపు')}</button>}
            <button className="btn small" onClick={startOver}>{T(lang, 'Discard', 'हटाओ', 'రద్దు')}</button>
          </div>
        </>
      )}

      <div className="grow" />
      {talk.micError && <p className="warn">{micMessage(talk.micError, lang)}</p>}
      <TalkButton talk={talk} label={SAY.hold[lang]} />
      <TypeBox
        placeholder={T(lang, 'No mic? Type what you would say', 'माइक नहीं? यहां लिखिए', 'మైక్ లేదా? ఇక్కడ టైప్ చేయండి')}
        onText={(t) => {
          talk.cancel();
          stopSpeaking();
          handle(t);
        }}
      />
    </>
  );
}

// ---------- responder ----------

function ResponderView({
  snap, session, lang, hasGps, send, sendAck, setUnit,
}: {
  snap: Snapshot | null; session: Session; lang: Lang; hasGps: boolean; send: SendFn;
  sendAck: (s: AckStatus) => void; setUnit: (unitId: string | null) => void;
}) {
  const [mode, setMode] = useState<'hold' | 'live' | 'manual' | 'feed'>('hold');
  const [readAloud, setReadAloud] = useState(true);
  const [seenId, setSeenId] = useState<string | null>(null); // newest message seen in the feed
  const task = snap?.dispatches.filter((d) => d.unitId === session.unitId && d.status !== 'done').pop();
  const incident = task && snap?.incidents.find((i) => i.id === task.incidentId);
  const spokenTask = useRef<string | null>(null);
  const lastHeard = useRef<string | null>(null);

  // speak each new dispatch once
  useEffect(() => {
    if (task && incident && spokenTask.current !== task.id) {
      spokenTask.current = task.id;
      if (mode !== 'live') speak((l) => dispatchText(incident.fields, l), lang);
    }
  }, [task, incident, lang, mode]);

  // walkie-talkie: speak what other people say on the channel
  const others = (snap?.messages ?? []).filter((m) => m.from !== session.name && (m.kind === 'talk' || m.kind === 'report'));
  const newest = others[others.length - 1];
  useEffect(() => {
    if (!newest) return;
    if (lastHeard.current === null) {
      lastHeard.current = newest.id; // do not read out history on joining
      return;
    }
    if (newest.id !== lastHeard.current) {
      lastHeard.current = newest.id;
      if (readAloud && mode !== 'live' && !isSpeaking()) speak(() => `${newest.from}: ${newest.text}`, newest.lang);
    }
  }, [newest, mode, readAloud]);

  // unread count for the Feed tab: messages from others since the feed was last open
  const all = snap?.messages ?? [];
  const lastId = all[all.length - 1]?.id ?? null;
  useEffect(() => {
    if (mode === 'feed' || seenId === null) setSeenId(lastId);
  }, [mode, lastId, seenId]);
  const seenAt = all.findIndex((m) => m.id === seenId);
  const unread = mode === 'feed' ? 0 : all.slice(seenAt + 1).filter((m) => m.from !== session.name).length;

  /** Replies to a dispatch and plain talk skip the read-back. */
  const intercept = (text: string, report: boolean): string | null => {
    if (report) return null;
    const status = task ? ackFromSpeech(text) : null;
    if (status) {
      sendAck(status);
      return `${ACK_LABEL[lang][status]}`;
    }
    send('talk', text);
    return SAY.talkSent[lang];
  };

  return (
    <>
      <select className="unitpick" value={session.unitId ?? ''} onChange={(e) => setUnit(e.target.value || null)} aria-label="Your unit">
        <option value="">{T(lang, 'Choose your unit…', 'अपनी टीम चुनिए…', 'మీ బృందాన్ని ఎంచుకోండి…')}</option>
        {(snap?.units ?? []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
      </select>

      {task && incident && (
        <div className="task">
          <small>{T(lang, 'Task', 'काम', 'పని')} · {ACK_LABEL[lang][task.status]}</small>
          <p>{dispatchText(incident.fields, lang)}</p>
          <div className="replies">
            {(['received', 'on the way', 'reached', 'done'] as AckStatus[]).map((s) => (
              <button key={s} className={task.status === s ? 'on' : ''} onClick={() => sendAck(s)}>{ACK_LABEL[lang][s]}</button>
            ))}
          </div>
        </div>
      )}

      <div className="seg wide">
        <button className={mode === 'hold' ? 'on' : ''} onClick={() => setMode('hold')}>{T(lang, 'Hold', 'दबाकर', 'నొక్కి')}</button>
        <button className={mode === 'live' ? 'on' : ''} onClick={() => setMode('live')}>{T(lang, 'Live', 'लाइव', 'లైవ్')}</button>
        <button className={mode === 'manual' ? 'on' : ''} onClick={() => setMode('manual')}>{T(lang, 'Manual', 'हाथ से', 'మాన్యువల్')}</button>
        <button className={mode === 'feed' ? 'on' : ''} onClick={() => setMode('feed')}>
          {T(lang, 'Feed', 'फ़ीड', 'ఫీడ్')}{unread > 0 && <span className="unread">{unread > 99 ? '99+' : unread}</span>}
        </button>
      </div>

      {mode !== 'feed' && <ChannelFeed snap={snap} me={session.name} />}
      {mode === 'feed' && (
        <LiveFeed snap={snap} me={session.name} lang={lang} readAloud={readAloud} setReadAloud={setReadAloud} onSend={(t) => send('talk', t)} />
      )}

      {mode === 'hold' && <VoiceFlow lang={lang} hasGps={hasGps} send={send} hint={SAY.hold[lang]} intercept={intercept} allowMessage />}
      {mode === 'live' && <LiveMode lang={lang} hasGps={hasGps} send={send} onAck={task ? sendAck : undefined} />}
      {mode === 'manual' && <ManualForm lang={lang} send={send} />}
    </>
  );
}

function ChannelFeed({ snap, me }: { snap: Snapshot | null; me: string }) {
  const last = (snap?.messages ?? []).slice(-4).reverse();
  if (!last.length) return null;
  return (
    <div className="chan">
      {last.map((m) => (
        <p key={m.id} className={m.from === me ? 'mine' : ''}>
          <b>{m.from}</b> {m.text}
        </p>
      ))}
    </div>
  );
}

// ---------- live feed: everything said in the operation, as it happens ----------

const KIND_TAG = {
  report: { en: 'Report', hi: 'रिपोर्ट', te: 'రిపోర్ట్' },
  talk: { en: 'Talk', hi: 'बात', te: 'మాట' },
  ack: { en: 'Status', hi: 'स्थिति', te: 'స్థితి' },
  dispatch: { en: 'Dispatch', hi: 'आदेश', te: 'ఆదేశం' },
} as const;
const ROLE_TAG = {
  responder: { en: 'Rescuer', hi: 'बचाव दल', te: 'రెస్క్యూ' },
  volunteer: { en: 'Volunteer', hi: 'स्वयंसेवक', te: 'వాలంటీర్' },
  victim: { en: 'Resident', hi: 'निवासी', te: 'నివాసి' },
  officer: { en: 'Command', hi: 'कमांड', te: 'కమాండ్' },
  system: { en: 'System', hi: 'सिस्टम', te: 'సిస్టమ్' },
} as const;

function LiveFeed({
  snap, me, lang, readAloud, setReadAloud, onSend,
}: {
  snap: Snapshot | null; me: string; lang: Lang; readAloud: boolean; setReadAloud: (v: boolean) => void; onSend: (text: string) => void;
}) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);
  const messages = [...(snap?.messages ?? [])].reverse(); // newest first
  const ago = (t: number) => {
    const sec = Math.max(0, Math.round((now - t) / 1000));
    return sec < 10 ? T(lang, 'now', 'अभी', 'ఇప్పుడే') : sec < 60 ? `${sec}s` : `${Math.round(sec / 60)} min`;
  };

  return (
    <>
      <div className="row2">
        <span className="livedot">{T(lang, 'Live', 'लाइव', 'లైవ్')} · {messages.length}</span>
        <label className="check">
          <input type="checkbox" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} />
          {T(lang, 'Read new messages aloud', 'नए संदेश बोलकर सुनाएं', 'కొత్త సందేశాలను చదివి వినిపించు')}
        </label>
      </div>
      <div className="stream">
        {messages.length === 0 && <p className="hint">{T(lang, 'Nothing said yet.', 'अभी तक कुछ नहीं कहा गया.', 'ఇంకా ఏమీ చెప్పలేదు.')}</p>}
        {messages.map((m) => (
          <div key={m.id} className={`s-msg ${m.from === me ? 'mine' : ''}`}>
            <div className="s-head">
              <span className={`k k-${m.kind}`}>{KIND_TAG[m.kind][lang]}</span>
              <b>{m.from}</b>
              <small>{ROLE_TAG[m.role][lang]} · {ago(m.at)}</small>
            </div>
            <p>{m.text}</p>
          </div>
        ))}
      </div>
      <div className="grow" />
      <TypeBox placeholder={T(lang, 'Message everyone in this operation', 'सबको संदेश भेजिए', 'అందరికీ సందేశం పంపండి')} onText={onSend} />
    </>
  );
}

// ---------- live mode: keeps listening, sends reports, ignores noise ----------

type LiveItem = { id: number; text: string; fields: Fields | null; state: 'waiting' | 'sent' | 'ignored' | 'cancelled'; note?: string };
const LIVE_DELAY = 4; // seconds to cancel before a heard report is sent

function LiveMode({ lang, hasGps, send, onAck }: { lang: Lang; hasGps: boolean; send: SendFn; onAck?: (s: AckStatus) => void }) {
  const [on, setOn] = useState(false);
  const [items, setItems] = useState<LiveItem[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const seq = useRef(0);

  const update = (id: number, patch: Partial<LiveItem>) => setItems((list) => list.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  const heard = (text: string) => {
    const id = ++seq.current;
    const push = (item: Omit<LiveItem, 'id' | 'text'>) => setItems((list) => [{ id, text, ...item }, ...list].slice(0, 12));
    const intent = intentOf(text);
    if (intent !== 'report') {
      const status = onAck ? ackFromSpeech(text) : null;
      if (status) {
        onAck!(status);
        push({ fields: null, state: 'sent', note: ACK_LABEL[lang][status] });
      } else if (intent !== 'talk') {
        // "Gate A is resolved", "the team has reached": follows up something already reported
        push({ fields: null, state: 'waiting' });
        timers.current.set(id, setTimeout(() => {
          timers.current.delete(id);
          send('talk', text).then((left) => update(id, { state: 'sent', note: left ? SAY.savedOffline[lang] : SAY.talkSent[lang] }));
        }, LIVE_DELAY * 1000));
      } else push({ fields: null, state: 'ignored' }); // chatter or noise: shown, not sent
      return;
    }
    const fields = extract(text);
    push({ fields, state: 'waiting' });
    timers.current.set(id, setTimeout(() => {
      timers.current.delete(id);
      send('report', text, fields).then((left) => update(id, { state: 'sent', note: left ? SAY.savedOffline[lang] : undefined }));
    }, LIVE_DELAY * 1000));
  };

  const cancelItem = (id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    update(id, { state: 'cancelled' });
  };

  const talk = useTalk(lang, heard);
  const toggle = () => {
    if (on) talk.cancel();
    else {
      stopSpeaking();
      talk.liveStart();
    }
    setOn(!on);
  };

  return (
    <>
      <button className={`livebtn ${on ? 'on' : ''}`} onClick={toggle}>
        {on ? `● ${T(lang, 'Listening — tap to stop', 'सुन रहा है — रोकने के लिए दबाएं', 'వింటోంది — ఆపడానికి నొక్కండి')}` : `${T(lang, 'Start live listening', 'लाइव सुनना शुरू करें', 'లైవ్ వినడం ప్రారంభించు')}`}
      </button>
      <p className="heard">
        {talk.interim
          ? `“${talk.interim}”`
          : T(lang, `Hands-free. Reports are sent ${LIVE_DELAY} seconds after you say them, unless you cancel. Other talk is ignored.`, `हाथ खाली रखिए. रिपोर्ट ${LIVE_DELAY} सेकंड बाद अपने आप जाती है, जब तक आप रद्द न करें. बाकी बातें छोड़ दी जाती हैं.`, `చేతులు ఖాళీగా ఉంచండి. రిపోర్ట్ ${LIVE_DELAY} సెకన్ల తర్వాత దానంతట అదే పంపబడుతుంది, మీరు రద్దు చేయకపోతే. ఇతర మాటలు వదిలేయబడతాయి.`)}
      </p>
      {talk.micError && <p className="warn">{micMessage(talk.micError, lang)}</p>}
      <div className="live-list">
        {items.map((it) => (
          <div key={it.id} className={`live-item ${it.state}`}>
            <p>“{it.text}”</p>
            {it.fields && (
              <small>
                {FIELD_KEYS.filter((k) => k !== 'blocked' || it.fields!.blocked.length).map((k) => `${FIELD_LABEL[lang][k]}: ${fieldText(it.fields!, k, lang, hasGps)}`).join(' · ')}
              </small>
            )}
            <div className="row2">
              <span className="state">
                {it.state === 'waiting' && `${T(lang, 'sending…', 'भेज रहा है…', 'పంపుతోంది…')}`}
                {it.state === 'sent' && `✓ ${it.note ?? T(lang, 'sent', 'भेज दिया', 'పంపబడింది')}`}
                {it.state === 'ignored' && T(lang, 'not a report — ignored', 'रिपोर्ट नहीं — छोड़ दिया', 'రిపోర్ట్ కాదు — వదిలేయబడింది')}
                {it.state === 'cancelled' && T(lang, 'cancelled', 'रद्द', 'రద్దయింది')}
              </span>
              {it.state === 'waiting' && <button className="btn small" onClick={() => cancelItem(it.id)}>{T(lang, 'Cancel', 'रद्द करें', 'రద్దు')}</button>}
            </div>
          </div>
        ))}
      </div>
      <div className="grow" />
      <TypeBox placeholder={T(lang, 'No mic? Type a phrase as if it was heard', 'माइक नहीं? सुनी हुई बात यहां लिखिए', 'మైక్ లేదా? విన్నట్లుగా ఇక్కడ టైప్ చేయండి')} onText={heard} />
    </>
  );
}

// ---------- manual mode: tap it in ----------

const QTY_NEEDS: Need[] = ['water', 'food', 'stretcher', 'wheelchair', 'blankets', 'oxygen', 'boat', 'ambulance'];
const URGENCIES: Urgency[] = ['critical', 'high', 'medium', 'low'];

function ManualForm({ lang, send }: { lang: Lang; send: SendFn }) {
  const [f, setF] = useState<Fields>({ ...EMPTY_FIELDS, urgency: 'medium' });
  const [blocked, setBlocked] = useState('');
  const [note, setNote] = useState('');
  const num = (v: string) => (v === '' ? null : Math.max(0, parseInt(v, 10) || 0));

  const toggle = (n: Need) =>
    setF((cur) => {
      const has = cur.needs.includes(n);
      const qty = { ...cur.qty };
      if (has) delete qty[n];
      return { ...cur, needs: has ? cur.needs.filter((x) => x !== n) : [...cur.needs, n], qty };
    });

  const submit = async () => {
    const fields: Fields = { ...f, landmark: f.landmark?.trim() || null, blocked: blocked.split(',').map((s) => s.trim()).filter(Boolean) };
    const summary = `[manual] ${FIELD_KEYS.map((k) => `${FIELD_LABEL.en[k]}: ${fieldText(fields, k, 'en')}`).join('; ')}`;
    const left = await send('report', summary, fields);
    setNote(left ? SAY.savedOffline[lang] : SAY.sent[lang]);
    setF({ ...EMPTY_FIELDS, urgency: 'medium' });
    setBlocked('');
  };

  return (
    <div className="manual">
      <label>{FIELD_LABEL[lang].landmark}
        <input value={f.landmark ?? ''} onChange={(e) => setF({ ...f, landmark: e.target.value })} placeholder={T(lang, 'leave empty to use GPS', 'खाली छोड़ें तो GPS', 'ఖాళీగా వదిలితే GPS')} />
      </label>
      <div className="three">
        <label>{T(lang, 'People', 'लोग', 'మంది')}<input inputMode="numeric" value={f.people ?? ''} onChange={(e) => setF({ ...f, people: num(e.target.value) })} /></label>
        <label>{T(lang, 'Families', 'परिवार', 'కుటుంబాలు')}<input inputMode="numeric" value={f.families ?? ''} onChange={(e) => setF({ ...f, families: num(e.target.value) })} /></label>
        <label>{T(lang, 'Critical', 'गंभीर', 'సీరియస్')}<input inputMode="numeric" value={f.critical ?? ''} onChange={(e) => setF({ ...f, critical: num(e.target.value) })} /></label>
      </div>
      <span className="lbl">{FIELD_LABEL[lang].needs}</span>
      <div className="needgrid">
        {NEEDS.map((n) => {
          const on = f.needs.includes(n);
          return (
            <div key={n} className={`needchip ${on ? 'on' : ''}`}>
              <button onClick={() => toggle(n)}>{NEED_LABEL[lang][n]}</button>
              {on && QTY_NEEDS.includes(n) && (
                <input inputMode="numeric" placeholder="#" aria-label={`${n} quantity`} value={f.qty[n] ?? ''} onChange={(e) => {
                  const q = num(e.target.value);
                  const qty = { ...f.qty };
                  if (q == null) delete qty[n]; else qty[n] = q;
                  setF({ ...f, qty });
                }} />
              )}
            </div>
          );
        })}
      </div>
      <span className="lbl">{FIELD_LABEL[lang].urgency}</span>
      <div className="seg wide">
        {URGENCIES.map((u) => <button key={u} className={f.urgency === u ? 'on' : ''} onClick={() => setF({ ...f, urgency: u })}>{fieldText({ ...f, urgency: u }, 'urgency', lang)}</button>)}
      </div>
      <label>{FIELD_LABEL[lang].blocked}
        <input value={blocked} onChange={(e) => setBlocked(e.target.value)} placeholder={T(lang, 'road names, comma separated', 'सड़कों के नाम, अल्पविराम से', 'రోడ్ల పేర్లు, కామాతో')} />
      </label>
      {note && <p className="prompt sent">✓ {note}</p>}
      <button className="bigbtn" onClick={submit}>{T(lang, 'Send report', 'रिपोर्ट भेजें', 'రిపోర్ట్ పంపు')}</button>
    </div>
  );
}

// ---------- resident who needs help ----------

function VictimView({ snap, session, lang, hasGps, send }: { snap: Snapshot | null; session: Session; lang: Lang; hasGps: boolean; send: SendFn }) {
  const [quick, setQuick] = useState('');
  const mine = (snap?.reports ?? []).filter((r) => r.from === session.name && r.role === 'victim');
  const incidentIds = new Set(mine.map((r) => r.incidentId));
  const coming = (snap?.dispatches ?? []).filter((d) => incidentIds.has(d.incidentId));
  const unitName = (id: string) => snap?.units.find((u) => u.id === id)?.name ?? id;

  // one tap for people who cannot speak or type
  const sos = async (needs: Need[], urgency: Urgency, label: string) => {
    const left = await send('report', `[SOS button] ${label}`, { ...EMPTY_FIELDS, needs, urgency });
    setQuick(left ? SAY.savedOffline[lang] : SAY.helpComing[lang]);
  };

  return (
    <>
      {!hasGps && <p className="warn">{T(lang, 'Your position is not available. Please say a street name or landmark.', 'आपकी जगह नहीं मिल रही. कृपया गली या पहचान की जगह बताइए.', 'మీ స్థానం అందడం లేదు. దయచేసి వీధి పేరు లేదా గుర్తు చెప్పండి.')}</p>}

      {mine.length > 0 && (
        <div className="task">
          <small>✓ {SAY.helpComing[lang]}</small>
          {coming.length === 0 && <p>{T(lang, 'Waiting for a team to be sent.', 'टीम भेजे जाने का इंतज़ार है.', 'బృందం పంపబడే వరకు వేచి ఉండండి.')}</p>}
          {coming.map((d) => <p key={d.id}>{unitName(d.unitId)} — {ACK_LABEL[lang][d.status]}</p>)}
        </div>
      )}

      <div className="sos">
        <button onClick={() => sos(['rescue'], 'high', 'Trapped, need rescue')}>{T(lang, 'Trapped', 'फंसे हैं', 'చిక్కుకున్నాం')}</button>
        <button onClick={() => sos(['medical'], 'critical', 'Medical emergency')}>{T(lang, 'Medical', 'मेडिकल', 'వైద్యం')}</button>
        <button onClick={() => sos(['food', 'water'], 'medium', 'Need food and water')}>{T(lang, 'Food / water', 'खाना / पानी', 'ఆహారం / నీళ్లు')}</button>
      </div>
      {quick && <p className="prompt sent">✓ {quick}</p>}

      <VoiceFlow
        lang={lang}
        hasGps={hasGps}
        send={send}
        hint={SAY.victimHint[lang]}
        // a resident who names no need is still asking to be rescued
        prepare={(f) => (f.needs.length ? f : { ...f, needs: ['rescue'], urgency: f.urgency === 'low' || f.urgency === 'medium' ? 'high' : f.urgency })}
      />
    </>
  );
}
