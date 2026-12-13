"""Tell handsets apart by how they transmit, not by the voice.

Two things give a handset away:

- Its crystal. No two are cut exactly alike, so every handset transmits a
  little off frequency, always by about the same amount. Measured in parts per
  million it is the same on every channel.
- Its CTCSS tone, an inaudible hum many handsets send to open each other's
  speakers. This is a setting, so it separates groups rather than handsets.

This is a good guess, not proof of identity. Two handsets can be within
tolerance of each other, and the offset drifts with temperature.
"""

from __future__ import annotations

import json
import threading
from dataclasses import asdict, dataclass
from pathlib import Path

import numpy as np

from .dsp import SUB_RATE

TONES = (
    67.0, 69.3, 71.9, 74.4, 77.0, 79.7, 82.5, 85.4, 88.5, 91.5, 94.8, 97.4, 100.0, 103.5, 107.2, 110.9, 114.8, 118.8,
    123.0, 127.3, 131.8, 136.5, 141.3, 146.2, 151.4, 156.7, 159.8, 162.2, 165.5, 167.9, 171.3, 173.8, 177.3, 179.9,
    183.5, 186.2, 189.9, 192.8, 196.6, 199.5, 203.5, 206.5, 210.7, 218.1, 225.7, 229.1, 233.6, 241.8, 250.3, 254.1,
)
TOLERANCE_PPM = 0.2  # about 90 Hz at 460 MHz; one handset measured within 13 Hz over a minute


def find_tone(sub: np.ndarray) -> float | None:
    """The CTCSS tone in a transmission, or None. Needs about a second."""
    if len(sub) < SUB_RATE:
        return None
    window = np.hanning(len(sub))
    spectrum = np.abs(np.fft.rfft((sub - sub.mean()) * window, 1 << 16)) * 2.0 / window.sum()
    hz = np.fft.rfftfreq(1 << 16, 1.0 / SUB_RATE)
    band = (hz > 60.0) & (hz < 260.0)
    peak = np.argmax(np.where(band, spectrum, 0.0))
    level = spectrum[peak]
    # a real tone is steady and holds most of the energy down there; a deep voice does not
    if level < 120.0 or level**2 / 2.0 < 0.4 * np.mean(sub**2):
        return None
    nearest = min(TONES, key=lambda t: abs(t - hz[peak]))
    return nearest if abs(nearest - hz[peak]) < 1.2 else None


@dataclass
class Radio:
    id: str
    name: str
    ppm: float
    tones: dict[str, float | None]  # by frequency in MHz
    heard: int = 0
    last_heard: str = ""
    last_channel: str = ""


class Radios:
    """The handsets heard so far. Names survive a restart."""

    def __init__(self, path: Path | None = None) -> None:
        self.path = path
        self.lock = threading.RLock()
        self.known: list[Radio] = []
        if path and path.exists():
            self.known = [Radio(**r) for r in json.loads(path.read_text(encoding="utf-8"))]

    def _save(self) -> None:
        if self.path:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.path.with_suffix(".tmp")
            tmp.write_text(json.dumps([asdict(r) for r in self.known], ensure_ascii=False, indent=2), encoding="utf-8")
            tmp.replace(self.path)

    def find(self, freq_hz: float, offset_hz: float, tone: float | None = None) -> tuple[Radio | None, bool]:
        """(best match, whether it is clear). Changes nothing, so it is safe to call mid-sentence."""
        ppm, where = offset_hz / freq_hz * 1e6, f"{freq_hz / 1e6:.5f}"
        with self.lock:
            near = sorted(
                (abs(r.ppm - ppm), i) for i, r in enumerate(self.known)
                # a different tone on the same channel means a different handset
                if tone is None or r.tones.get(where) in (None, tone)
            )
            if not near or near[0][0] > TOLERANCE_PPM:
                return None, False
            clear = len(near) < 2 or near[1][0] - near[0][0] > TOLERANCE_PPM / 2
            return self.known[near[0][1]], clear

    def heard(self, freq_hz: float, offset_hz: float, tone: float | None, channel: str, at: str) -> tuple[Radio, bool]:
        """Record a transmission: the handset it came from, new if no match."""
        with self.lock:
            radio, clear = self.find(freq_hz, offset_hz, tone)
            ppm = offset_hz / freq_hz * 1e6
            if radio is None:
                number = 1 + max((int(r.id[1:]) for r in self.known), default=0)
                radio, clear = Radio(f"r{number}", f"Radio {number}", ppm, {}), True
                self.known.append(radio)
            radio.ppm += 0.2 * (ppm - radio.ppm)  # follow slow drift
            if tone is not None:
                radio.tones[f"{freq_hz / 1e6:.5f}"] = tone
            radio.heard += 1
            radio.last_heard, radio.last_channel = at, channel
            self._save()
            return radio, clear

    def name_of(self, radio_id: str | None) -> str | None:
        with self.lock:
            return next((r.name for r in self.known if r.id == radio_id), None)

    def rename(self, radio_id: str, name: str) -> bool:
        """Naming a handset like an existing one joins the two: it had drifted apart."""
        with self.lock:
            radio = next((r for r in self.known if r.id == radio_id), None)
            name = name.strip()[:40]
            if radio is None or not name:
                return False
            for other in [r for r in self.known if r is not radio and r.name.lower() == name.lower()]:
                radio.heard += other.heard
                radio.tones = {**other.tones, **radio.tones}
                self.known.remove(other)
            radio.name = name
            self._save()
            return True

    def forget(self, radio_id: str) -> bool:
        with self.lock:
            before = len(self.known)
            self.known = [r for r in self.known if r.id != radio_id]
            self._save()
            return len(self.known) < before

    def as_list(self) -> list[dict]:
        with self.lock:
            return [asdict(r) for r in self.known]
