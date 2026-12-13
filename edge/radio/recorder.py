"""Cuts one channel's audio into clips, one per transmission."""

from __future__ import annotations

from datetime import datetime, timedelta
from pathlib import Path

import numpy as np

from ..clips import write_meta, write_wav
from .channels import Channel
from .dsp import AUDIO_RATE, BLOCK_SEC, Blocks
from .identity import find_tone

ECHO_DB = 10.0
SURE_BLOCKS = round(0.3 / BLOCK_SEC)


class Recorder:
    def __init__(self, channel: Channel, root: Path, hang_sec: float = 1.0, min_sec: float = 0.4, max_sec: float = 60.0) -> None:
        self.channel = channel
        self.root = root
        self.hang = round(hang_sec / BLOCK_SEC)
        self.min = round(min_sec / BLOCK_SEC)
        self.max = round(max_sec / BLOCK_SEC)
        self.saved = 0
        self.echoes = 0
        self._reset()

    def _reset(self) -> None:
        self.audio: list[np.ndarray] = []
        self.quiet = 0
        # of the blocks with a signal:
        self.snr: list[float] = []
        self.offset: list[float] = []
        self.sub: list[np.ndarray] = []
        self.likeness: dict[str, np.ndarray] = {}

    @property
    def seconds(self) -> float:
        """Length so far; 0 when nobody is talking."""
        return len(self.audio) * BLOCK_SEC

    def offset_hz(self) -> float | None:
        """How far off frequency the handset is, once there is enough to tell."""
        # the first blocks are skipped: a handset takes a moment to settle
        return float(np.median(self.offset[10:])) if len(self.offset) >= 40 else None

    def so_far(self) -> np.ndarray:
        """The transmission up to now, for words on screen while somebody is talking."""
        return np.concatenate(self.audio[: len(self.audio) - self.quiet])

    @property
    def sure(self) -> bool:
        """Long enough to be somebody talking, and to tell an echo from the real thing."""
        return len(self.snr) >= SURE_BLOCKS and not self.is_echo()

    def compare(self, mine: Blocks, other: Blocks, other_id: str) -> None:
        """A handset close to the dongle also appears, weaker, on channels it is not using.
        Such an echo carries the same audio, so keep count of how alike the two are."""
        both = mine.open & other.open
        if both.any() and np.median(other.power_db[both] - mine.power_db[both]) > ECHO_DB:
            a, b = mine.audio[both].ravel(), other.audio[both].ravel()
            self.likeness[other_id] = self.likeness.get(other_id, np.zeros(3)) + [a @ b, a @ a, b @ b]

    def is_echo(self) -> bool:
        return any(abs(ab) > 0.6 * np.sqrt(aa * bb) > 0 for ab, aa, bb in self.likeness.values())

    def feed(self, b: Blocks, ended_at: datetime) -> list[Path]:
        """Add blocks; `ended_at` is the clock time of the last one. Returns the clips saved."""
        saved = []
        for i in range(len(b.open)):
            if b.open[i]:
                if not self.audio:
                    self.started_at = ended_at - timedelta(seconds=(len(b.open) - i) * BLOCK_SEC)
                self.snr.append(float(b.snr_db[i]))
                self.offset.append(float(b.offset_hz[i]))
                self.sub.append(b.sub[i])
                self.quiet = 0
            elif not self.audio:
                continue
            else:
                self.quiet += 1
            self.audio.append(b.audio[i])
            if self.quiet >= self.hang or len(self.audio) >= self.max:
                if path := self.finish():
                    saved.append(path)
        return saved

    def finish(self) -> Path | None:
        """Save what has been recorded so far. Safe to call at any time."""
        if len(self.snr) < self.min:
            self._reset()
            return None  # a squelch blip
        if self.is_echo():
            self.echoes += 1
            self._reset()
            return None
        samples, snr, offset, tone = self.so_far(), self.snr, self.offset_hz(), find_tone(np.concatenate(self.sub))
        self._reset()
        peak = float(np.abs(samples).max())
        if peak > 1e-6:
            samples = samples * (0.85 / peak)

        c = self.channel
        folder = self.root / self.started_at.strftime("%Y-%m-%d") / c.folder
        folder.mkdir(parents=True, exist_ok=True)
        name = self.started_at.strftime("%H-%M-%S-%f")[:-3]
        write_wav(folder / f"{name}.wav", samples, AUDIO_RATE)
        path = folder / f"{name}.json"
        write_meta(path, {
            "status": "recorded",
            "audio": f"{name}.wav",
            "channel": c.id,
            "channelName": c.name,
            "freqMhz": c.freq_hz / 1e6,
            "lang": c.lang,
            "startedAt": self.started_at.isoformat(timespec="milliseconds"),
            "durationMs": round(len(samples) / AUDIO_RATE * 1000),
            "snrDb": round(float(np.median(snr)), 1),
            "freqErrorHz": None if offset is None else round(offset),
            "toneHz": tone,
        })
        self.saved += 1
        return path
