"""The voice edge: radio in, words out, with an event for everything in between.

    from edge import RadioEngine, load_settings

    engine = RadioEngine(load_settings())

    @engine.on("clip")
    def heard(clip):
        if clip["status"] == "transcribed":
            print(clip["channelName"], clip.get("radioName"), clip["text"])

    engine.run()

Events:
    status  {"state", "message"}    listening, no dongle, ...
    frame   about 8 a second: the spectrum, and every channel's signal
    words   {"channel", "text"}     what has been said so far, while somebody is talking
    clip    one transmission, sent again at each step:
            recorded -> cleaned -> transcribed (or rejected)
    radios  the handsets known, whenever one is heard
    rescue  {"state", "message"}    the connection to the command centre: off, connected, waiting
"""

from __future__ import annotations

import base64
import threading
import time
from collections import defaultdict, deque
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import datetime
from pathlib import Path
from typing import Callable

import numpy as np

from .audio.clean import clean
from .clips import DEFAULT_DIR, read_meta, read_wav, recent, write_meta
from .pipeline import clean_file
from .radio.channels import Channel, Settings, capacity
from .radio.dsp import AUDIO_RATE, CHUNK_SEC, ChannelBank, ChannelReceiver, band_noise, power_spectrum
from .radio.identity import Radios
from .radio.recorder import Recorder
from .radio.source import RtlSource, SourceError
from .rescue import Link
from .stt import SttError, Transcriber

SPECTRUM_BINS = 1024
RETRY_SEC = 3.0
WORDS_EVERY_SEC = 1.5  # how often unfinished speech is transcribed
CHUNK_MS = CHUNK_SEC * 1000


class RadioEngine:
    def __init__(
        self,
        settings: Settings,
        clips: Path = DEFAULT_DIR,
        transcriber: Transcriber | None = None,
        radios: Radios | None = None,
        source: Callable | None = None,
    ) -> None:
        """`source(rate, centre_hz, gain_db, channels)` replaces the dongle, for tests and demos."""
        self.settings = settings
        self.clips = clips
        self.transcriber = transcriber or Transcriber(settings.stt, settings.vocabulary)
        self.radios = radios or Radios(clips / "radios.json")
        self.source = source or (lambda rate, centre, gain, channels: RtlSource(rate, centre, gain))
        self.status = {"state": "stopped", "message": ""}
        self.heard: list[Channel] = []  # the configured channels inside the current band
        self._recorders: list[Recorder] = []
        self.rate, self.centre_hz = 0, 0.0
        self.shared_ms = self.each_ms = self.total_ms = 0.0  # work per chunk: for the band, per channel, in all
        self.lost = 0
        self.recent: deque[dict] = deque(recent(clips, 200), maxlen=200)
        self._handlers: dict[str, list[Callable]] = defaultdict(list)
        self._stop = threading.Event()
        self._retune = threading.Event()
        self._thread: threading.Thread | None = None
        self._clip_work = ThreadPoolExecutor(3, "clip")
        self._word_work = ThreadPoolExecutor(3, "words")
        self._word_busy: set[str] = set()
        self.link = Link(self)

    # ---------- using it ----------

    def on(self, event: str, handler: Callable[[dict], None] | None = None):
        """engine.on("clip", fn), or as a decorator."""
        if handler is None:
            return lambda fn: self.on(event, fn)
        self._handlers[event].append(handler)
        return handler

    def off(self, event: str, handler: Callable) -> None:
        self._handlers[event].remove(handler)

    def start(self) -> None:
        for clip in list(self.recent):  # left unfinished when the program last stopped
            if clip["status"] in ("recorded", "cleaned") and "sttError" not in clip:
                path = self.clips / f"{clip['id']}.json"
                self._clip_work.submit(self._finish, path, read_meta(path))
        self._thread = threading.Thread(target=self._listen, name="radio", daemon=True)
        self._thread.start()
        self.link.start()

    def stop(self) -> None:
        """Stop listening and finish the clips in hand. The engine cannot be started again."""
        self._stop.set()
        self._retune.set()
        if self._thread:
            self._thread.join(timeout=10)
        self._word_work.shutdown(cancel_futures=True)
        self._clip_work.shutdown()
        self.link.stop()
        self._set_status("stopped")

    def run(self, seconds: float | None = None) -> None:
        """Listen until Ctrl+C, for `seconds`, or until a file source runs out."""
        until = None if seconds is None else time.monotonic() + seconds
        self.start()
        try:
            while self._thread.is_alive() and (until is None or time.monotonic() < until):
                self._thread.join(0.2)
        except KeyboardInterrupt:
            pass
        self.stop()

    def configure(self, settings: Settings) -> None:
        """Apply new settings. Retunes only if the radio itself is affected."""
        old = self.settings
        if (old.rescue_url, old.rescue_code) != (settings.rescue_url, settings.rescue_code) and settings.rescue_since == old.rescue_since:
            settings = replace(settings, rescue_since="")  # another operation: start from now
        self.settings = settings
        self.transcriber.mode, self.transcriber.vocabulary = settings.stt, settings.vocabulary
        if _radio_part(old) != _radio_part(settings):
            self._retune.set()
            return
        # only names or languages changed: carry on without missing a word
        new = {c.id: c for c in settings.channels}
        self.heard = [new.get(c.id, c) for c in self.heard]
        for recorder in self._recorders:
            recorder.channel = new.get(recorder.channel.id, recorder.channel)

    def state(self) -> dict:
        return {
            "status": self.status,
            "settings": self.settings.to_dict(),
            "band": {"rate": self.rate, "centreMhz": self.centre_hz / 1e6},
            "heard": [c.id for c in self.heard],
            "capacity": {
                "narrow": capacity(self.rate, 12.5) if self.rate else 0,
                "wide": capacity(self.rate, 25) if self.rate else 0,
                # leaves 30% spare for cleaning and transcribing
                "computer": int((0.7 * CHUNK_MS - self.shared_ms) / self.each_ms) if self.each_ms else None,
            },
            "load": round(self.total_ms / CHUNK_MS, 3),
            "lost": self.lost,
            "stt": self.transcriber.available(),
            "rescue": self.link.status,
            "radios": self.radios.as_list(),
            "clips": list(self.recent),
        }

    # ---------- listening ----------

    def _emit(self, event: str, data: dict) -> None:
        for handler in list(self._handlers[event]):
            try:
                handler(data)
            except Exception as exc:  # somebody else's handler must not stop the radio
                print(f"handler for {event} failed: {exc!r}", flush=True)

    def _set_status(self, state: str, message: str = "") -> None:
        self.status = {"state": state, "message": message}
        self._emit("status", self.status)

    def _listen(self) -> None:
        while not self._stop.is_set():
            self._retune.clear()
            settings, source = self.settings, None
            try:
                self.rate, self.centre_hz, self.heard = settings.tuning()
                source = self.source(self.rate, self.centre_hz, settings.gain_db, self.heard)
                self._set_status("listening")
                self._receive(source)
                if not self._stop.is_set() and not self._retune.is_set():
                    return  # a file source has ended
            except SourceError as exc:
                self._set_status("no dongle", str(exc))
                self._retune.wait(RETRY_SEC)
            finally:
                if source is not None:
                    source.close()

    def _receive(self, source) -> None:
        channels = self.heard
        bank = ChannelBank(self.rate, [c.freq_hz - self.centre_hz for c in channels], [c.width_khz for c in channels])
        receivers = [ChannelReceiver(c.squelch_db, r) for c, r in zip(channels, bank.rounding_hz)]
        recorders = self._recorders = [Recorder(c, self.clips) for c in channels]
        next_words = [WORDS_EVERY_SEC] * len(channels)
        lost_before = self.lost
        try:
            for iq in source:
                t0 = time.perf_counter()
                now = datetime.now().astimezone()
                spectrum = power_spectrum(iq, SPECTRUM_BINS)
                noise = band_noise(iq)
                wide = bank.process(iq)
                t1 = time.perf_counter()
                blocks = [receiver.process(z, noise) for receiver, z in zip(receivers, wide)]
                talking = [i for i, b in enumerate(blocks) if b.open.any()]
                for i in talking:
                    for j in talking:
                        if i != j:
                            recorders[i].compare(blocks[i], blocks[j], channels[j].id)
                for i, (recorder, b) in enumerate(zip(recorders, blocks)):
                    for path in recorder.feed(b, now):
                        self._saved(path)
                    if not recorder.seconds:
                        next_words[i] = WORDS_EVERY_SEC
                    elif recorder.seconds >= next_words[i] and not recorder.is_echo():
                        next_words[i] = recorder.seconds + WORDS_EVERY_SEC
                        self._hear_words(recorder)
                t2 = time.perf_counter()
                self._measure((t1 - t0) * 1000, (t2 - t1) * 1000, len(channels))
                self.lost = lost_before + source.dropped
                # one byte per bin: 0 is -130 dB, and each step is half a dB
                packed = np.clip((spectrum + 130.0) * 2.0, 0, 255).astype(np.uint8)
                self._emit("frame", {
                    "spectrum": base64.b64encode(packed.tobytes()).decode(),
                    "channels": [self._describe(r, b) for r, b in zip(recorders, blocks)],
                    "load": round(self.total_ms / CHUNK_MS, 3),
                    "lost": self.lost,
                })
                if self._retune.is_set():
                    return
        finally:
            for recorder in recorders:
                if path := recorder.finish():
                    self._saved(path)
            self._recorders = []

    def _measure(self, shared: float, channels: float, count: int) -> None:
        def smooth(old: float, new: float) -> float:
            return 0.95 * old + 0.05 * new if old else new

        self.shared_ms = smooth(self.shared_ms, shared)
        self.each_ms = smooth(self.each_ms, channels / max(1, count))
        self.total_ms = smooth(self.total_ms, shared + channels)

    def _describe(self, recorder: Recorder, b) -> dict:
        info = {
            "id": recorder.channel.id,
            "snr": round(max(0.0, float(b.snr_db.mean())), 1),
            "talking": bool(b.open.any()) and recorder.sure,
            "seconds": round(recorder.seconds, 1),
        }
        if recorder.seconds:
            info["echo"], info["sure"] = recorder.is_echo(), recorder.sure
            if (offset := recorder.offset_hz()) is not None:
                radio, _ = self.radios.find(recorder.channel.freq_hz, offset)
                info["radio"] = radio.name if radio else "New handset"
        return info

    def _hear_words(self, recorder: Recorder) -> None:
        """Transcribe what has been said so far. Skipped if the last try is still running."""
        channel = recorder.channel
        # the local model is too slow to start over every second
        if channel.id in self._word_busy or self.transcriber.mode in ("off", "local"):
            return
        audio, started = recorder.so_far(), recorder.started_at.isoformat(timespec="milliseconds")
        self._word_busy.add(channel.id)

        def work() -> None:
            try:
                spoken = len(clean(audio, AUDIO_RATE).audio) > 0
                level = 0.85 / max(float(np.abs(audio).max()), 1e-6)  # as loud as the finished clip will be
                heard = self.transcriber.transcribe(audio * level, channel.lang, quick=True) if spoken else None
                if heard and heard.text:
                    self._emit("words", {"channel": channel.id, "startedAt": started, "text": heard.text})
            except SttError:
                pass  # the finished clip is transcribed anyway
            finally:
                self._word_busy.discard(channel.id)

        self._word_work.submit(work)

    # ---------- finished clips ----------

    def _saved(self, path: Path) -> None:
        meta = read_meta(path)
        if meta["freqErrorHz"] is not None:
            radio, clear = self.radios.heard(
                meta["freqMhz"] * 1e6, meta["freqErrorHz"], meta["toneHz"], meta["channelName"], meta["startedAt"],
            )
            meta |= {"radio": radio.id, "radioName": radio.name, "radioSure": clear}
            self._emit("radios", {"radios": self.radios.as_list()})
        self._update(path, meta)
        self._clip_work.submit(self._finish, path, meta)

    def _update(self, path: Path, meta: dict) -> None:
        write_meta(path, meta)
        shown = {"id": path.relative_to(self.clips).with_suffix("").as_posix(), **meta}
        for i, old in enumerate(list(self.recent)):
            if old["id"] == shown["id"]:
                self.recent[i] = shown
                break
        else:
            self.recent.appendleft(shown)
        self._emit("clip", shown)

    def mark(self, clip_id: str, **more) -> None:
        """Add something to a clip's record."""
        clip = next((c for c in self.recent if c["id"] == clip_id), None)
        if clip:
            self._update(self.clips / f"{clip_id}.json", {k: v for k, v in clip.items() if k != "id"} | more)

    def _finish(self, path: Path, meta: dict) -> None:
        try:
            if meta["status"] == "recorded":
                meta = meta | clean_file(path.with_name(meta["audio"]))
                self._update(path, meta)
            if meta["status"] == "cleaned":
                self.transcribe(path, meta)
        except Exception as exc:
            self._update(path, meta | {"status": "rejected", "reason": f"could not be processed: {exc}"})

    def transcribe(self, path: Path, meta: dict | None = None) -> dict:
        """Transcribe a clip. Call it again later if it failed: the audio is kept.

        This uses the audio as received. The cleaned version is for people: on real clips,
        noise reduction made the words worse, and once hid that the speaker was using Telugu.
        """
        meta = dict(meta or read_meta(path))
        meta.pop("sttError", None)
        try:
            heard = self.transcriber.transcribe(read_wav(path.with_name(meta["audio"]))[0], meta.get("lang"))
            if heard:
                meta |= {"status": "transcribed", "text": heard.text, "textLang": heard.lang, "engine": heard.engine, "sttMs": heard.ms, "unsure": heard.unsure}
        except SttError as exc:
            meta["sttError"] = str(exc)
        self._update(path, meta)
        return meta


def _radio_part(s: Settings) -> tuple:
    """The settings that need the radio to be retuned when they change."""
    return [replace(c, name="", lang=None) for c in s.channels], s.gain_db, s.rate, s.centre_hz
