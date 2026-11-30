'use client';
// Speech in and out for the mobile web client.
//
// STT PROVIDER SEAM: this file is the fallback path, using the phone's
// built-in recognition (Web Speech API). When Wispr Flow API access is
// confirmed, add a second `listen` here that records audio and sends it to
// Wispr, and fall back to this one when it fails. Callers only use
// `listen()` and `speak()`, so nothing else has to change.
import type { Lang } from './types';

export const LOCALE: Record<Lang, string> = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN' };

/* eslint-disable @typescript-eslint/no-explicit-any */
const SR = () => (typeof window === 'undefined' ? null : (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null);

export const sttSupported = () => !!SR();

export type Listening = { stop: () => void; cancel: () => void };

/** Listen until `stop()` (hold-to-talk) or, with `hold: false`, for one utterance.
 *  `onDone` always fires once, with '' when nothing was heard. */
export function listen(
  lang: Lang,
  opts: {
    hold: boolean;
    onInterim?: (text: string) => void;
    /** live mode: called with each finished phrase while listening continues; `onDone` then gets '' */
    onSegment?: (text: string) => void;
    onDone: (text: string) => void;
    onError?: (code: string) => void;
  },
): Listening {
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

/** Speak in `lang`, or in English when the phone has no voice for it.
 *  `make` builds the sentence for whichever language is used. */
export function speak(make: (lang: Lang) => string, lang: Lang, onEnd?: () => void) {
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    onEnd?.();
  };
  if (typeof window === 'undefined' || !window.speechSynthesis) {
    setTimeout(end, 0);
    return;
  }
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
  if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
};
