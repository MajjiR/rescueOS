"""Where IQ samples come from: the dongle, or a recorded file."""

from __future__ import annotations

import queue
import subprocess
import sys
import threading
import time
from pathlib import Path

import numpy as np

from .channels import Channel
from .dsp import AUDIO_RATE, CHUNK_SEC, chunk_samples
from .simulate import chunks, transmit


class SourceError(Exception):
    """The dongle is missing, was unplugged, or stopped sending."""


class RtlSource:
    """The dongle, run in its own process (dongle.py says why)."""

    COMMAND = [sys.executable, str(Path(__file__).with_name("dongle.py"))]

    def __init__(self, rate: int, centre_hz: float, gain_db: float) -> None:
        self.size = chunk_samples(rate)
        self.dropped = 0
        self._chunks: queue.Queue[bytes | None] = queue.Queue(maxsize=32)  # about 4 seconds
        self._messages: list[str] = []
        self._process = subprocess.Popen(
            [*self.COMMAND, str(rate), str(centre_hz), str(gain_db), str(self.size)],
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        )
        self._threads = [threading.Thread(target=f, daemon=True) for f in (self._read, self._read_messages)]
        for t in self._threads:
            t.start()
        try:
            self._first = self._next(timeout=10.0)
        except SourceError:
            self.close()
            raise

    def _read(self) -> None:
        # always reading, so slow disk writes elsewhere never hold up the dongle
        while len(raw := self._process.stdout.read(self.size * 2)) == self.size * 2:
            try:
                self._chunks.put_nowait(raw)
            except queue.Full:
                self.dropped += 1
        self._chunks.put(None)

    def _read_messages(self) -> None:
        for line in self._process.stderr:
            self._messages.append(line.decode(errors="replace").strip())

    def _next(self, timeout: float) -> np.ndarray:
        try:
            raw = self._chunks.get(timeout=timeout)
        except queue.Empty:
            raise SourceError("The dongle stopped sending.") from None
        if raw is None:
            self._threads[1].join(timeout=1.0)
            said = [m.removeprefix("ERROR ") for m in self._messages if m.startswith("ERROR ")]
            raise SourceError(said[-1] if said else "The dongle stopped. Was it unplugged?")
        return to_iq(raw)

    def __iter__(self):
        yield self._first
        while True:
            yield self._next(timeout=3.0)

    def close(self) -> None:
        self._process.kill()
        self._process.wait(timeout=5.0)
        while not self._chunks.empty():  # makes room for the reader's last item
            self._chunks.get_nowait()
        for t in self._threads:
            t.join(timeout=2.0)
        self._process.stdout.close()
        self._process.stderr.close()


def to_iq(raw: bytes) -> np.ndarray:
    """The dongle's bytes (I, Q, I, Q, ... from 0 to 255) as complex samples."""
    x = (np.frombuffer(raw, np.uint8).astype(np.float32) - 127.5) / 127.5
    return x[0::2] + 1j * x[1::2]


class FileSource:
    """Plays back a raw recording made with `rtl_sdr` (unsigned 8-bit I and Q)."""

    dropped = 0

    def __init__(self, path: Path, rate: int) -> None:
        self.path = path
        self.size = chunk_samples(rate)

    def __iter__(self):
        with self.path.open("rb") as f:
            while len(raw := f.read(self.size * 2)) == self.size * 2:
                yield to_iq(raw)

    def close(self) -> None:
        pass


class DemoSource:
    """Simulated handsets that replay voices over and over, in real time."""

    dropped = 0
    CRYSTAL_PPM = (-2.5, 0.9, 2.1, -0.8)  # one per pretend handset

    def __init__(self, rate: int, centre_hz: float, channels: list[Channel], voices: list[np.ndarray]) -> None:
        self.rate, self.centre, self.channels, self.voices = rate, centre_hz, channels, voices[: len(self.CRYSTAL_PPM)]
        self.size = chunk_samples(rate)

    def __iter__(self):
        started, sent, turn = time.monotonic(), 0, 0
        while True:
            talks = []
            for i, voice in enumerate(self.voices if self.channels else []):
                freq = self.channels[(i * 3 + turn) % len(self.channels)].freq_hz
                offset = freq * (1 + self.CRYSTAL_PPM[i] * 1e-6) - self.centre
                talks.append((1.0 + 1.7 * i, offset, voice[: 12 * AUDIO_RATE]))
            for iq in chunks(transmit(20.48, talks, self.rate, seed=turn), self.size):
                yield iq
                sent += 1
                time.sleep(max(0.0, started + sent * CHUNK_SEC - time.monotonic()))
            turn += 1

    def close(self) -> None:
        pass
