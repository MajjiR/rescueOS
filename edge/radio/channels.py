"""Which channels to listen to, and where to tune the dongle to hear them all."""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

import yaml

from .dsp import CUTOFF_HZ

DEFAULT_CONFIG = Path(__file__).parent.parent / "config" / "channels.yaml"
SAMPLE_RATES = (256_000, 1_024_000, 2_048_000)
CLEAR_OF_CENTRE_HZ = 20_000  # the dongle has a false signal at its exact centre


@dataclass(frozen=True)
class Channel:
    id: str
    name: str
    freq_hz: float
    lang: str | None = None
    width_khz: float = 25.0
    squelch_db: float = 12.0

    @property
    def folder(self) -> str:
        return f"{self.freq_hz / 1e6:.5f}".rstrip("0") + "MHz_" + (re.sub(r"[^\w-]+", "_", self.name).strip("_") or self.id)


def load_channels(path: Path) -> tuple[float, list[Channel]]:
    """Return (gain in dB, channels)."""
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    channels = []
    for i, c in enumerate(data.get("channels") or [], start=1):
        if "freq_mhz" not in c:
            raise ValueError(f"{path}: channel {i} has no freq_mhz")
        width = float(c.get("width_khz", 25))
        if width not in CUTOFF_HZ:
            raise ValueError(f"{path}: channel {i} has width_khz {width:g}; use 25 or 12.5")
        channels.append(Channel(
            id=str(c.get("id", f"ch{i}")),
            name=str(c.get("name", f"Channel {i}")),
            freq_hz=round(float(c["freq_mhz"]) * 1e6),
            lang=c.get("lang"),
            width_khz=width,
            squelch_db=float(c.get("squelch_db", 12)),
        ))
    if not channels:
        raise ValueError(f"{path}: no channels")
    if len({c.id for c in channels}) < len(channels):
        raise ValueError(f"{path}: two channels have the same id")
    return float(data.get("gain_db", 14.4)), channels


def plan_tuning(freqs_hz: list[float]) -> tuple[int, float]:
    """Pick the lowest sample rate, and a centre, that cover every channel."""
    low, high = min(freqs_hz), max(freqs_hz)
    for rate in SAMPLE_RATES:
        reach = 0.4 * rate  # the dongle's filter rolls off towards the edges
        best = None
        centre = high - reach
        while centre <= low + reach:
            clear = min(min(abs(f - centre) for f in freqs_hz), rate / 4)
            spread = max(abs(f - centre) for f in freqs_hz)
            if clear >= CLEAR_OF_CENTRE_HZ and (best is None or (clear, -spread) > best[0]):
                best = ((clear, -spread), centre)
            centre += 1_000
        if best:
            return rate, best[1]
    raise ValueError(f"channels span {(high - low) / 1e6:.2f} MHz; one dongle covers about {0.8 * SAMPLE_RATES[-1] / 1e6:.1f} MHz")
