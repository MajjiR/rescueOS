'use client';
// Speech in and out for the phone page and the command centre.
//
// Two paths, same interface (`listen()` and `speak()`):
//   Sarvam AI   - the phone records audio and our server turns it into text;
//                 our server returns spoken audio. Used when the server has a key.
//   Built-in    - the browser's own recognition and voices (Web Speech API).
//                 Used when there is no key, and when Sarvam's voice fails.
//                 (If Sarvam's transcription fails the audio is gone: the
//                 phone reports it and the person speaks again or types.)
import type { Lang } from './types';

export const LOCALE: Record<Lang, string> = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN' };

/* eslint-disable @typescript-eslint/no-explicit-any */

let sarvam = false;
/** Called once the page knows whether the server has a Sarvam key. */
export const setSarvam = (on: boolean) => {
  sarvam = on;
};
export const sarvamActive = () => sarvam;

let anyLanguage = false;
/** Let the speech service detect the language instead of being told which one to expect. */
export const setAnyLanguage = (on: boolean) => {
  anyLanguage = on;
};

const SR = () => (typeof window === 'undefined' ? null : (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null);
const canRecord = () =>
  typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof (window as any).MediaRecorder !== 'undefined';

/** Can this device take speech at all, by either path? */
export const sttSupported = () => !!SR() || (sarvam && canRecord());

export type Listening = { stop: () => void; cancel: () => void };

type ListenOpts = {
  hold: boolean;
  onInterim?: (text: string) => void;
  /** live mode: called with each finished phrase while listening continues; `onDone` then gets '' */
  onSegment?: (text: string) => void;
  onDone: (text: string) => void;
  onError?: (code: string) => void;
};

/** Listen until `stop()` (hold-to-talk) or, with `hold: false`, for one utterance.
 *  `onDone` always fires once, with '' when nothing was heard. */
export function listen(lang: Lang, opts: ListenOpts): Listening {
  // Live mode needs a continuous stream of phrases, which the built-in recogniser gives.
  if (sarvam && canRecord() && !opts.onSegment) return recordForSarvam(lang, opts);
  return listenBuiltIn(lang, opts);
}

// ---------- Sarvam: record, send, get text ----------

function recordForSarvam(lang: Lang, opts: ListenOpts): Listening {
  const chunks: Blob[] = [];
  let rec: any = null;
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let stopped = false;
  let cancelled = false;
  let finished = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let meter: ReturnType<typeof setInterval> | undefined;

  const cleanup = () => {
    clearTimeout(timer);
    clearInterval(meter);
    stream?.getTracks().forEach((t) => t.stop());
    ctx?.close().catch(() => {});
  };
  const finish = (text: string) => {
    if (finished) return;
    finished = true;
    cleanup();
    if (!cancelled) opts.onDone(text);
  };
  const stop = () => {
    stopped = true;
    if (rec && rec.state !== 'inactive') rec.stop();
  };

  navigator.mediaDevices
    .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    .then((s) => {
      stream = s;
      if (cancelled) return cleanup();
      const MR = (window as any).MediaRecorder;
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => MR.isTypeSupported?.(m)) ?? '';
      rec = new MR(s, mime ? { mimeType: mime } : undefined);
      rec.ondataavailable = (e: any) => e.data?.size && chunks.push(e.data);
      rec.onstop = async () => {
        cleanup();
        if (cancelled) return finish('');
        const blob = new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' });
        if (blob.size < 1500) return finish(''); // a tap, not speech
        opts.onInterim?.('…');
        try {
          const form = new FormData();
          form.append('file', blob, blob.type.includes('mp4') ? 'speech.mp4' : 'speech.webm');
          form.append('lang', anyLanguage ? 'auto' : lang);
          const res = await fetch('/api/voice/stt', { method: 'POST', body: form });
          if (!res.ok) throw new Error(String(res.status));
          finish(String((await res.json()).text ?? ''));
        } catch {
          opts.onError?.('speech service unavailable');
          finish('');
        }
      };
      rec.start();
      if (stopped) return rec.stop(); // the button was released before the microphone opened

      if (opts.hold) {
        timer = setTimeout(stop, 28_000); // the service is meant for clips under 30 seconds
        return;
      }
      // one utterance: stop after a pause that follows speech, or after 7 seconds
      timer = setTimeout(stop, 7000);
      try {
        ctx = new AudioContext();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        ctx.createMediaStreamSource(s).connect(analyser);
        const buf = new Uint8Array(analyser.fftSize);
        const began = Date.now();
        let spoke = false;
        let lastLoud = began;
        meter = setInterval(() => {
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (const v of buf) sum += ((v - 128) / 128) ** 2;
          const now = Date.now();
          if (Math.sqrt(sum / buf.length) > 0.035) {
            spoke = true;
            lastLoud = now;
          }
          if ((spoke && now - lastLoud > 1100) || (!spoke && now - began > 5000)) stop();
        }, 100);
      } catch {
        /* no level meter: the 7-second limit still applies */
      }
    })
    .catch((e) => {
      opts.onError?.(e?.name === 'NotAllowedError' ? 'not-allowed' : 'audio-capture');
      finish('');
    });

  return {
    stop,
    cancel: () => {
      cancelled = true;
      stop();
      finished = true;
      cleanup();
    },
  };
}

// ---------- built-in recognition ----------

function listenBuiltIn(lang: Lang, opts: ListenOpts): Listening {
  const Ctor = SR();
  const parts: string[] = [];
  let active = true;
  let finished = false;
  let rec: any = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const finish = (deliver: boolean) => {
    if (finished) return;
    finished = true;
    active = false;
    clearTimeout(timer);
    if (deliver) opts.onDone(parts.join(' ').trim());
  };

  // One short recognition at a time, restarted while the button is held.
  // (Continuous mode repeats words on Android Chrome.)
  const startOne = () => {
    let cur = '';
    rec = new Ctor();
    rec.lang = LOCALE[lang];
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e: any) => {
      cur = Array.from(e.results as ArrayLike<any>).map((r) => r[0].transcript).join(' ').trim();
      opts.onInterim?.([...parts, cur].join(' '));
    };
    rec.onerror = (e: any) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') {
        active = false;
        opts.onError?.(e.error);
      }
    };
    rec.onend = () => {
      if (cur && opts.onSegment) opts.onSegment(cur);
      else if (cur) parts.push(cur);
      if (active && opts.hold) {
        try { startOne(); } catch { finish(true); }
      } else finish(true);
    };
    rec.start();
  };

  if (!Ctor) {
    setTimeout(() => finish(true), 0);
  } else {
    try {
      startOne();
      if (!opts.hold) timer = setTimeout(() => { active = false; rec?.stop(); }, 7000);
    } catch {
      setTimeout(() => finish(true), 0);
    }
  }

  return {
    stop: () => {
      active = false;
      try { rec?.stop(); } catch { /* already stopped */ }
      setTimeout(() => finish(true), 1500); // in case onend never arrives
    },
    cancel: () => {
      finish(false);
      try { rec?.abort(); } catch { /* already stopped */ }
    },
  };
}

// ---------- speaking ----------

let player: HTMLAudioElement | null = null;
let turn = 0; // each speak() or stopSpeaking() starts a new turn; older audio must not play
const clips = new Map<string, string>(); // sentence -> audio URL, so repeated prompts are instant

/** Speak in `lang`. `make` builds the sentence for whichever language is used:
 *  the built-in path falls back to English when the phone has no voice for `lang`. */
export function speak(make: (lang: Lang) => string, lang: Lang, onEnd?: () => void) {
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    onEnd?.();
  };
  if (typeof window === 'undefined') return void setTimeout(end, 0);
  stopSpeaking();
  const mine = turn;
  if (!sarvam) return speakBuiltIn(make, lang, end);

  const text = make(lang);
  const id = `${lang}:${text}`;
  (async () => {
    let url = clips.get(id);
    if (!url) {
      const res = await fetch('/api/voice/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, lang }) });
      if (!res.ok) throw new Error(String(res.status));
      url = URL.createObjectURL(await res.blob());
      clips.set(id, url);
    }
    if (mine !== turn) return end(); // something newer is being said
    const audio = new Audio(url);
    player = audio;
    audio.onended = end;
    audio.onerror = () => speakBuiltIn(make, lang, end);
    await audio.play();
  })().catch(() => {
    // the service failed, or the browser refused to play: use the phone's own voice
    if (mine === turn) speakBuiltIn(make, lang, end);
    else end();
  });
}

function speakBuiltIn(make: (lang: Lang) => string, lang: Lang, end: () => void) {
  if (!window.speechSynthesis) return void setTimeout(end, 0);
  const synth = window.speechSynthesis;
  synth.cancel();
  const voices = synth.getVoices();
  const voiceFor = (l: Lang) => voices.find((v) => v.lang.replace('_', '-').toLowerCase().startsWith(l));
  const use: Lang = voices.length && !voiceFor(lang) ? 'en' : lang;
  const text = make(use);
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LOCALE[use];
  const v = voiceFor(use);
  if (v) u.voice = v;
  u.onend = end;
  u.onerror = end;
  synth.speak(u);
  setTimeout(end, 8000 + text.length * 150); // some browsers never fire onend
}

export const stopSpeaking = () => {
  turn++;
  if (typeof window === 'undefined') return;
  if (player) {
    player.onended = null;
    player.pause();
    player = null;
  }
  window.speechSynthesis?.cancel();
};

export const isSpeaking = () =>
  typeof window !== 'undefined' && ((!!player && !player.paused && !player.ended) || !!window.speechSynthesis?.speaking);
