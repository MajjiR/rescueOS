"""Speech to text: Sarvam when there is a key and internet, else Whisper on this computer."""

from __future__ import annotations

import importlib.util
import io
import json
import os
import threading
import time
import urllib.error
import urllib.request
import uuid
import wave
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

RATE = 16_000
SARVAM_MAX_SEC = 28  # it refuses anything over 30
MODES = ("auto", "cloud", "local", "off")
LOCALES = {"en": "en-IN", "hi": "hi-IN", "te": "te-IN", "kn": "kn-IN", "ta": "ta-IN", "ml": "ml-IN", "mr": "mr-IN", "bn": "bn-IN"}


@dataclass
class Transcript:
    text: str
    lang: str | None
    engine: str  # "sarvam" or "whisper"
    ms: int
    unsure: list[str] = field(default_factory=list)  # hinted words that may not have been said


class SttError(Exception):
    pass


def sarvam_key() -> str:
    """From the environment, or the .env file the console already uses."""
    if key := os.environ.get("SARVAM_API_KEY", "").strip():
        return key
    env = Path(__file__).resolve().parent.parent / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8-sig").splitlines():
            name, _, value = line.partition("=")
            if name.strip() == "SARVAM_API_KEY":
                return value.strip().strip("\"'")
    return ""


def wav_bytes(audio: np.ndarray) -> bytes:
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((np.clip(audio, -1, 1) * 32767).astype("<i2").tobytes())
    return out.getvalue()


def split(audio: np.ndarray, max_sec: float = SARVAM_MAX_SEC) -> list[np.ndarray]:
    """Cut long audio into parts, each at the quietest moment near the limit."""
    parts, longest, window = [], int(max_sec * RATE), RATE // 5
    while len(audio) > longest:
        start = longest * 2 // 3
        power = np.convolve(audio[start:longest] ** 2, np.ones(window), mode="valid")
        cut = start + int(np.argmin(power)) + window // 2
        parts.append(audio[:cut])
        audio = audio[cut:]
    return [*parts, audio]


class Transcriber:
    """`vocabulary` is names to expect: places, teams, call signs. It helps a lot on radio audio,
    but it can also put words in people's mouths: with "stretcher" in the list, a real recording
    of "mic testing 1 2 3" came back as "stretcher testing 1 2 3". So a finished clip is also
    transcribed without it, and hinted words heard only with the hint are listed in `unsure`.
    """

    def __init__(self, mode: str = "auto", vocabulary: list[str] | None = None, whisper_model: str = "small") -> None:
        self.mode = mode
        self.vocabulary = vocabulary or []
        self.whisper_model = whisper_model
        self.key = sarvam_key()
        self._whisper = None
        self._whisper_lock = threading.Lock()
        self._failures = 0
        self._skip_cloud_until = 0.0

    def available(self) -> dict[str, bool]:
        return {"cloud": bool(self.key), "local": importlib.util.find_spec("faster_whisper") is not None}

    def transcribe(self, audio: np.ndarray, lang: str | None = None, quick: bool = False) -> Transcript | None:
        """16 kHz mono in, words out. None when speech-to-text is off.

        `quick` is for words shown while somebody is still talking: cloud only, short wait.
        """
        if self.mode == "off":
            return None
        have = self.available()
        problem = "no Sarvam key, and faster-whisper is not installed"
        if self.mode != "local" and have["cloud"]:
            if self.mode == "cloud" or time.monotonic() >= self._skip_cloud_until:
                try:
                    result = self._sarvam(audio, lang, self.vocabulary, 4.0 if quick else 8.0)
                    self._failures = 0
                    return result if quick else self._check(result, audio, lang)
                except SttError as exc:
                    problem = str(exc)
                    self._failures += 1
                    if self._failures >= 3:  # no internet: stop waiting for it on every clip
                        self._skip_cloud_until, self._failures = time.monotonic() + 60.0, 0
            else:
                problem = "Sarvam could not be reached"
        if self.mode != "cloud" and have["local"] and not quick:
            return self._local(audio, lang)
        raise SttError(problem)

    def _check(self, result: Transcript, audio: np.ndarray, lang: str | None) -> Transcript:
        hinted = [w for w in self.vocabulary if w.lower() in result.text.lower()]
        if hinted:
            try:
                plain = self._sarvam(audio, lang, [], 8.0)
                result.ms += plain.ms
                heard = plain.text.lower()
            except SttError:
                heard = ""  # cannot be checked, so none of them is certain
            result.unsure = [w for w in hinted if w.lower() not in heard]
        return result

    def _sarvam(self, audio: np.ndarray, lang: str | None, vocabulary: list[str], timeout: float) -> Transcript:
        heard = [self._ask_sarvam(part, lang, vocabulary, timeout) for part in split(audio)]
        return Transcript(
            " ".join(h.text for h in heard if h.text), next((h.lang for h in heard if h.lang), None), "sarvam", sum(h.ms for h in heard),
        )

    def _ask_sarvam(self, audio: np.ndarray, lang: str | None, vocabulary: list[str], timeout: float) -> Transcript:
        started = time.perf_counter()
        fields = {"model": "saaras:v4", "language_code": LOCALES.get(lang or "", "unknown")}
        if vocabulary:
            fields["keyterms"] = json.dumps(vocabulary[:50], ensure_ascii=False)
        mark = uuid.uuid4().hex
        body = b"".join(
            f'--{mark}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields.items()
        )
        body += f'--{mark}\r\nContent-Disposition: form-data; name="file"; filename="clip.wav"\r\nContent-Type: audio/wav\r\n\r\n'.encode()
        body += wav_bytes(audio) + f"\r\n--{mark}--\r\n".encode()
        request = urllib.request.Request(
            "https://api.sarvam.ai/speech-to-text", body,
            {"api-subscription-key": self.key, "Content-Type": f"multipart/form-data; boundary={mark}"},
        )
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                out = json.load(response)
        except urllib.error.HTTPError as exc:
            raise SttError(f"Sarvam refused the clip ({exc.code})") from exc
        except (OSError, ValueError) as exc:
            raise SttError("Sarvam could not be reached") from exc
        ms = round((time.perf_counter() - started) * 1000)
        return Transcript(str(out.get("transcript") or "").strip(), (out.get("language_code") or "")[:2] or None, "sarvam", ms)

    def _local(self, audio: np.ndarray, lang: str | None) -> Transcript:
        with self._whisper_lock:
            started = time.perf_counter()
            try:
                if self._whisper is None:
                    from faster_whisper import WhisperModel

                    self._whisper = WhisperModel(self.whisper_model, device="cpu", compute_type="int8")
                segments, info = self._whisper.transcribe(
                    audio.astype(np.float32), language=lang, beam_size=5,
                    condition_on_previous_text=False, hotwords=", ".join(self.vocabulary) or None,
                )
                text = " ".join(s.text.strip() for s in segments)
            except Exception as exc:
                raise SttError(f"Whisper failed: {exc}") from exc
            return Transcript(text, info.language, "whisper", round((time.perf_counter() - started) * 1000))
