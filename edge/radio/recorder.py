"""Cuts one channel's audio into clips, one per transmission."""

from __future__ import annotations

from datetime import datetime, timedelta
from pathlib import Path

import numpy as np

from ..clips import write_meta, write_wav
from .channels import Channel
from .dsp import AUDIO_RATE, BLOCK_SEC, Blocks


class Recorder:
    def __init__(self, channel: Channel, root: Path, hang_sec: float = 1.0, min_sec: float = 0.4, max_sec: float = 60.0) -> None:
        self.channel = channel
        self.root = root
        self.hang = round(hang_sec / BLOCK_SEC)
        self.min = round(min_sec / BLOCK_SEC)
        self.max = round(max_sec / BLOCK_SEC)
        self.saved = 0
        self._reset()

    def _reset(self) -> None:
        self.audio: list[np.ndarray] = []
        self.snr: list[float] = []  # of the blocks with a signal
        self.quiet = 0
        self.freq_error_hz = 0.0

    def feed(self, b: Blocks, ended_at: datetime) -> None:
        """Add blocks; `ended_at` is the clock time of the last one."""
        for i in range(len(b.open)):
            if b.open[i]:
                if not self.audio:
                    self.started_at = ended_at - timedelta(seconds=(len(b.open) - i) * BLOCK_SEC)
                self.snr.append(float(b.snr_db[i]))
                self.quiet = 0
                if b.freq_error_hz:
                    self.freq_error_hz = b.freq_error_hz
            elif not self.audio:
                continue
            else:
                self.quiet += 1
            self.audio.append(b.audio[i])
            if self.quiet >= self.hang or len(self.audio) >= self.max:
                self.finish()

    def finish(self) -> Path | None:
        """Save what has been recorded so far. Safe to call at any time."""
        audio, snr, quiet = self.audio, self.snr, self.quiet
        freq_error = self.freq_error_hz
        self._reset()
        if len(snr) < self.min:
            return None  # a squelch blip
        samples = np.concatenate(audio[: len(audio) - quiet])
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
            "freqErrorHz": round(freq_error),
        })
        self.saved += 1
        return path
