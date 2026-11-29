'use client';
// Mobile web client: hold to speak -> read-back -> spoken yes/no -> send.
// Also the team view: hear a dispatch, reply received / on the way / reached / done.
import { useCallback, useEffect, useRef, useState } from 'react';
import { act, useSnapshot } from '@/lib/client';
import { ackFromSpeech, correction, detectField, extract, yesNo } from '@/lib/extract';
import { ACK_LABEL, FIELD_LABEL, LANG_NAME, SAY, changed, dispatchText, fieldText, readback, sayCorrect } from '@/lib/phrases';
import { listen, speak, stopSpeaking, sttSupported, type Listening } from '@/lib/speech';
import type { AckStatus, FieldKey, Fields, Lang, ReportInput } from '@/lib/types';

const LANGS: Lang[] = ['te', 'hi', 'en'];
const FIELD_KEYS: FieldKey[] = ['landmark', 'people', 'needs', 'blocked', 'urgency'];

// ---------- offline outbox ----------
// A confirmed report is written to the phone first and removed only when the
// server has it. The server ignores a clientId it has already stored.

const OUTBOX = 'rescueos.outbox';
const readOutbox = (): ReportInput[] => {
  try {
    return JSON.parse(localStorage.getItem(OUTBOX) ?? '[]');
  } catch {
    return [];
  }
};
const writeOutbox = (q: ReportInput[]) => localStorage.setItem(OUTBOX, JSON.stringify(q));

let flushing = false;
async function flushOutbox(): Promise<number> {
  if (flushing) return readOutbox().length;
  flushing = true;
  try {
    for (const r of readOutbox()) {
      try {
        const res = await fetch('/api/reports', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(r),
        });
        if (res.status >= 500) break; // server trouble: keep it, retry later
      } catch {
        break; // no network: keep it, retry later
      }
      writeOutbox(readOutbox().filter((x) => x.clientId !== r.clientId));
    }
  } finally {
    flushing = false;
  }
  return readOutbox().length;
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
    (hold: boolean) => {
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
    cancel,
  };
}

function TalkButton({ talk, label }: { talk: ReturnType<typeof useTalk>; label: string }) {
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
      <span className="mic">🎙</span>
      <span>{talk.listening ? '● ● ●' : label}</span>
    </button>
  );
}

// ---------- page ----------

export default function Mobile() {
  const [lang, setLang] = useState<Lang>('en');
  const [mode, setMode] = useState<'report' | 'team'>('report');
  const [canListen, setCanListen] = useState(true);

  useEffect(() => {
    const saved = localStorage.getItem('rescueos.lang') as Lang | null;
    if (saved && LANGS.includes(saved)) setLang(saved);
    setCanListen(sttSupported());
    window.speechSynthesis?.getVoices(); // start loading the voice list
  }, []);

  const pickLang = (l: Lang) => {
    setLang(l);
    localStorage.setItem('rescueos.lang', l);
  };

  return (
    <main className="m">
      <header className="m-top">
        <div className="brand">
          Rescue<span>OS</span>
        </div>
        <div className="seg">
          {LANGS.map((l) => (
            <button key={l} className={l === lang ? 'on' : ''} onClick={() => pickLang(l)}>
              {LANG_NAME[l]}
            </button>
          ))}
        </div>
      </header>
      <div className="seg wide">
        <button className={mode === 'report' ? 'on' : ''} onClick={() => setMode('report')}>Report</button>
        <button className={mode === 'team' ? 'on' : ''} onClick={() => setMode('team')}>Rescue team</button>
      </div>
      {!canListen && (
        <p className="warn">
          This browser has no speech recognition. Use Chrome on Android or Safari on iPhone, or type below.
        </p>
      )}
      {mode === 'report' ? <ReportFlow key={lang} lang={lang} /> : <TeamFlow key={lang} lang={lang} />}
    </main>
  );
}

// ---------- report flow ----------

type Flow = {
  phase: 'idle' | 'review' | 'fixing' | 'sent';
  transcript: string;
  corrections: string[];
  fields: Fields | null;
  fixField: FieldKey | null;
  prompt: string;
};
const EMPTY: Flow = { phase: 'idle', transcript: '', corrections: [], fields: null, fixField: null, prompt: '' };

function ReportFlow({ lang }: { lang: Lang }) {
  const [flow, setFlow] = useState<Flow>(EMPTY);
  const ref = useRef<Flow>(EMPTY);
  const sayId = useRef(0);
  const [pending, setPending] = useState(0);
  const [typed, setTyped] = useState('');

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

  const submit = async () => {
    const cur = ref.current;
    if (!cur.fields || cur.phase === 'sent') return;
    talk.cancel();
    const report: ReportInput = {
      clientId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      createdAt: Date.now(),
      transcript: cur.transcript,
      corrections: cur.corrections,
      lang,
      fields: cur.fields,
    };
    writeOutbox([...readOutbox(), report]); // saved on the phone before any network call
    set({ phase: 'sent', fixField: null });
    const left = await flushOutbox();
    setPending(left);
    say((l) => (left ? SAY.savedOffline[l] : SAY.sent[l]), false);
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

    // a new report
    if (cur.phase === 'idle' || cur.phase === 'sent' || !cur.fields) {
      const fields = extract(text);
      set({ phase: 'review', transcript: text, corrections: [], fields, fixField: null });
      say((l) => readback(fields, l), true);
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
    const keys = Object.keys(patch) as FieldKey[];
    if (keys.length) {
      const fields = { ...cur.fields, ...patch };
      set({ phase: 'review', fields, fixField: null, corrections: [...cur.corrections, text] });
      say((l) => changed(fields, keys, l), true);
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

  // sync the outbox whenever the network may be back
  useEffect(() => {
    const sync = () =>
      flushOutbox().then((left) => {
        setPending(left);
        // a report that was waiting has now gone through
        if (!left && ref.current.phase === 'sent') set({ prompt: SAY.sent[lang] });
      });
    sync();
    const t = setInterval(() => readOutbox().length && sync(), 4000);
    window.addEventListener('online', sync);
    return () => {
      clearInterval(t);
      window.removeEventListener('online', sync);
      stopSpeaking();
    };
  }, []);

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
      {pending > 0 && (
        <p className="warn">
          {pending} report{pending > 1 ? 's' : ''} saved on this phone — will send when the network returns.
        </p>
      )}

      {phase === 'idle' && !talk.listening && <p className="hint">{SAY.hold[lang]}</p>}
      {(talk.interim || flow.transcript) && (
        <p className="heard">“{talk.interim || flow.transcript}”</p>
      )}

      {fields && (
        <div className={`fields ${phase}`}>
          {FIELD_KEYS.map((k) => (
            <button
              key={k}
              className={`field ${flow.fixField === k ? 'wrong' : ''}`}
              disabled={!reviewing}
              onClick={() => fixOne(k)}
            >
              <span>{FIELD_LABEL[lang][k]}</span>
              <b>{fieldText(fields, k, lang)}</b>
            </button>
          ))}
        </div>
      )}

      {flow.prompt && <p className={`prompt ${phase}`}>{phase === 'sent' ? '✓ ' : '🔊 '}{flow.prompt}</p>}

      {reviewing && (
        <div className="yn">
          <button className="yes" onClick={submit}>✓ {{ en: 'Yes, send', hi: 'हाँ, भेजो', te: 'అవును, పంపు' }[lang]}</button>
          <button className="no" onClick={() => { talk.cancel(); askWhich(); }}>✗ {{ en: 'No', hi: 'नहीं', te: 'కాదు' }[lang]}</button>
        </div>
      )}

      <div className="grow" />
      {talk.micError && <p className="warn">Microphone blocked ({talk.micError}). Allow it in the browser, or type below.</p>}
      <TalkButton talk={talk} label={SAY.hold[lang]} />

      <form
        className="typed"
        onSubmit={(e) => {
          e.preventDefault();
          if (!typed.trim()) return;
          talk.cancel();
          stopSpeaking();
          handle(typed.trim());
          setTyped('');
        }}
      >
        <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="No mic? Type what you would say" aria-label="Type instead of speaking" />
        <button className="btn">Go</button>
        {phase !== 'idle' && <button type="button" className="btn" onClick={startOver}>New</button>}
      </form>
    </>
  );
}

// ---------- team flow ----------

const REPLIES: AckStatus[] = ['received', 'on the way', 'reached', 'done'];

function TeamFlow({ lang }: { lang: Lang }) {
  const { snap, online, refresh } = useSnapshot(2500);
  const [teamId, setTeamId] = useState('alpha');
  const [note, setNote] = useState('');
  const spoken = useRef<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('rescueos.team');
    if (saved) setTeamId(saved);
    return stopSpeaking;
  }, []);

  const task = snap?.dispatches.filter((d) => d.teamId === teamId && d.status !== 'done').pop();
  const incident = task && snap?.incidents.find((i) => i.id === task.incidentId);
  const instruction = incident ? dispatchText(incident.fields, lang) : '';

  // speak each new dispatch once
  useEffect(() => {
    if (task && incident && spoken.current !== task.id) {
      spoken.current = task.id;
      speak((l) => dispatchText(incident.fields, l), lang);
    }
  }, [task, incident, lang]);

  const reply = async (status: AckStatus) => {
    if (!task) return;
    const ok = await act({ type: 'ack', dispatchId: task.id, status });
    setNote(ok ? `✓ ${ACK_LABEL[lang][status]}` : 'Not sent — no network. Try again.');
    if (ok) speak((l) => ACK_LABEL[l][status], lang);
    refresh();
  };

  const talk = useTalk(lang, (text) => {
    const status = ackFromSpeech(text);
    if (status && task) reply(status);
    else {
      setNote(`“${text}” — ${SAY.notUnderstood[lang]}`);
      speak((l) => SAY.notUnderstood[l], lang);
    }
  });

  return (
    <>
      <div className="seg wide">
        {(snap?.teams ?? []).map((t) => (
          <button
            key={t.id}
            className={t.id === teamId ? 'on' : ''}
            onClick={() => {
              setTeamId(t.id);
              setNote('');
              localStorage.setItem('rescueos.team', t.id);
            }}
          >
            {t.name}
          </button>
        ))}
      </div>
      {!online && <p className="warn">No connection to the command centre.</p>}

      {task ? (
        <>
          <div className="task">
            <small>{ACK_LABEL[lang][task.status]}</small>
            <p>{instruction}</p>
            <button className="btn small" onClick={() => incident && speak((l) => dispatchText(incident.fields, l), lang)}>🔊 Repeat</button>
          </div>
          <div className="replies">
            {REPLIES.map((s) => (
              <button key={s} className={task.status === s ? 'on' : ''} onClick={() => reply(s)}>
                {ACK_LABEL[lang][s]}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="hint">{{ en: 'No task yet. Waiting for dispatch.', hi: 'अभी कोई काम नहीं. इंतज़ार करें.', te: 'ఇంకా పని లేదు. ఆదేశం కోసం వేచి ఉండండి.' }[lang]}</p>
      )}
      {note && <p className="prompt">{note}</p>}

      <div className="grow" />
      {talk.micError && <p className="warn">Microphone blocked ({talk.micError}). Use the buttons above.</p>}
      {talk.interim && <p className="heard">“{talk.interim}”</p>}
      {task && <TalkButton talk={talk} label={SAY.hold[lang]} />}
    </>
  );
}
