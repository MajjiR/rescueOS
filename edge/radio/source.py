"""Where IQ samples come from: the dongle, or a recorded file."""

from __future__ import annotations

import queue
import threading
from pathlib import Path

import numpy as np

from .dsp import chunk_samples


class SourceError(Exception):
    """The dongle is missing, was unplugged, or stopped sending."""


class RtlSource:
    """Reads the dongle on its own thread, so slow disk writes never lose samples."""

    def __init__(self, rate: int, centre_hz: float, gain_db: float) -> None:
        try:
            from rtlsdr import RtlSdr
        except ImportError as exc:
            raise SystemExit(f"Cannot load the RTL-SDR driver ({exc}).\nRun: pip install -r edge/requirements.txt")
        try:
            self.sdr = RtlSdr()
        except Exception as exc:
            raise SourceError(f"no dongle available ({exc}). Is it plugged in, and is SDR++ or another radio app closed?") from exc
        self.size = chunk_samples(rate)
        self.dropped = 0
        self._chunks: queue.Queue[np.ndarray] = queue.Queue(maxsize=32)  # about 4 seconds
        self._stop = threading.Event()
        self._error: Exception | None = None
        try:
            self.sdr.sample_rate = rate
            self.sdr.center_freq = centre_hz
            self.sdr.gain = gain_db
            for _ in range(3):
                self.sdr.read_samples(self.size)  # the first reads after tuning are not settled
        except Exception as exc:
            self.sdr.close()
            raise SourceError(f"the dongle would not start ({exc})") from exc
        self._thread = threading.Thread(target=self._read, daemon=True)
        self._thread.start()

    def _read(self) -> None:
        while not self._stop.is_set():
            try:
                samples = self.sdr.read_samples(self.size)
            except Exception as exc:
                self._error = exc
                return
            try:
                self._chunks.put_nowait(samples)
            except queue.Full:
                self.dropped += 1

    def __iter__(self):
        while True:
            try:
                yield self._chunks.get(timeout=3.0)
            except queue.Empty:
                raise SourceError(f"the dongle stopped sending ({self._error or 'no data for 3 seconds'})") from self._error

    def close(self) -> None:
        self._stop.set()
        self._thread.join(timeout=2.0)
        self.sdr.close()


class FileSource:
    """Plays back a raw recording made with `rtl_sdr` (unsigned 8-bit I and Q)."""

    dropped = 0

    def __init__(self, path: Path, rate: int) -> None:
        self.path = path
        self.size = chunk_samples(rate)

    def __iter__(self):
        with self.path.open("rb") as f:
            while len(raw := f.read(self.size * 2)) == self.size * 2:
                x = (np.frombuffer(raw, np.uint8).astype(np.float64) - 127.5) / 127.5
                yield x[0::2] + 1j * x[1::2]

    def close(self) -> None:
        pass
