"""Which channels to listen to, and where to tune the dongle to hear them all."""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field
from datetime import datetime
from pathlib import Path

import yaml

from .dsp import CUTOFF_HZ

CONFIG_DIR = Path(__file__).parent.parent / "config"
DEFAULT_CONFIG = CONFIG_DIR / "channels.yaml"
SAMPLE_RATES = (256_000, 1_024_000, 1_536_000, 2_048_000)
USABLE = 0.8  # the dongle's filter rolls off towards the edges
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
        return f"{self.freq_hz / 1e6:.5f}".rstrip("0") + "MHz_" + (re.sub(r"[^\w-]+", "_", self.name).strip("_") or "channel")


def _channel(c: dict, i: int) -> Channel:
    if not isinstance(c, dict) or "freq_mhz" not in c:
        raise ValueError(f"channel {i} has no freq_mhz")
    freq, width = float(c["freq_mhz"]), float(c.get("width_khz", 25))
    if not 24 <= freq <= 1766:
        raise ValueError(f"channel {i}: {freq:g} MHz is outside what the dongle can receive")
    if width not in CUTOFF_HZ:
        raise ValueError(f"channel {i} has width_khz {width:g}; use 25 or 12.5")
    return Channel(
        id=str(c.get("id") or f"ch{i}"),
        name=str(c.get("name") or f"Channel {i}")[:40],
        freq_hz=round(freq * 1e6),
        lang=c.get("lang") or None,
        width_khz=width,
        squelch_db=min(40.0, max(4.0, float(c.get("squelch_db", 12)))),
    )


@dataclass
class Settings:
    """Everything that can be changed while listening."""

    channels: list[Channel]
    gain_db: float = 14.4
    rate: int | None = None  # None: work it out from the channels
    centre_hz: float | None = None
    vocabulary: list[str] = field(default_factory=list)
    stt: str = "auto"
    rescue_url: str = ""  # the RescueOS command centre, and the operation to send messages to
    rescue_code: str = ""
    rescue_since: str = ""  # nothing said before this moment is sent

    def __post_init__(self) -> None:
        if self.rescue_code and not self.rescue_since:
            self.rescue_since = datetime.now().astimezone().isoformat(timespec="seconds")

    @staticmethod
    def from_dict(data: dict) -> Settings:
        channels = [_channel(c, i) for i, c in enumerate(data.get("channels") or [], start=1)]
        if not channels:
            raise ValueError("no channels")
        if len({c.id for c in channels}) < len(channels):
            raise ValueError("two channels have the same id")
        rate, centre = data.get("rate"), data.get("centre_mhz")
        if (rate is None) != (centre is None):
            raise ValueError("set both rate and centre_mhz, or neither")
        if rate is not None and rate not in SAMPLE_RATES:
            raise ValueError(f"rate must be one of {SAMPLE_RATES}")
        if centre is not None and not 24 <= float(centre) <= 1766:
            raise ValueError("centre_mhz must be between 24 and 1766")
        stt = str(data.get("stt", "auto"))
        if stt not in ("auto", "cloud", "local", "off"):
            raise ValueError("stt must be auto, cloud, local or off")
        url, code = str(data.get("rescue_url") or "").strip().rstrip("/"), str(data.get("rescue_code") or "").strip().upper()
        if code and not re.fullmatch(r"[A-Z0-9-]{2,12}", code):
            raise ValueError("the operation code is the short one shown in the command centre, like E3BR")
        if code and not re.fullmatch(r"https?://[^\s/?#]+", url):
            raise ValueError("the RescueOS address looks like http://localhost:3000")
        since = str(data.get("rescue_since") or "")
        if since:
            datetime.fromisoformat(since)
        return Settings(
            rescue_url=url,
            rescue_code=code,
            rescue_since=since,
            channels=channels,
            gain_db=min(50.0, max(0.0, float(data.get("gain_db", 14.4)))),
            rate=rate,
            centre_hz=None if centre is None else float(centre) * 1e6,
            vocabulary=[str(v).strip() for v in data.get("vocabulary") or [] if str(v).strip()],
            stt=stt,
        )

    def to_dict(self) -> dict:
        return {
            "gain_db": self.gain_db,
            "rate": self.rate,
            "centre_mhz": None if self.centre_hz is None else self.centre_hz / 1e6,
            "vocabulary": self.vocabulary,
            "stt": self.stt,
            "rescue_url": self.rescue_url,
            "rescue_code": self.rescue_code,
            "rescue_since": self.rescue_since,
            "channels": [
                {"freq_mhz": c.freq_hz / 1e6, **{k: v for k, v in asdict(c).items() if k != "freq_hz"}} for c in self.channels
            ],
        }

    def tuning(self) -> tuple[int, float, list[Channel]]:
        """(sample rate, centre, the channels that can be heard from there)."""
        if self.rate is None or self.centre_hz is None:
            heard = best_window(self.channels)
            rate, centre = plan_tuning([c.freq_hz for c in heard])
            return rate, centre, heard
        reach = USABLE / 2 * self.rate
        return self.rate, self.centre_hz, [c for c in self.channels if abs(c.freq_hz - self.centre_hz) <= reach]


def load_settings(path: Path = DEFAULT_CONFIG) -> Settings:
    try:
        return Settings.from_dict(yaml.safe_load(path.read_text(encoding="utf-8")) or {})
    except (TypeError, ValueError, yaml.YAMLError) as exc:
        raise ValueError(f"{path}: {exc}") from exc


def load_presets(path: Path = CONFIG_DIR / "presets.yaml") -> list[dict]:
    """Presets with their channels written out in full."""
    presets = []
    for p in yaml.safe_load(path.read_text(encoding="utf-8")):
        c = p["channels"]
        freqs = c if isinstance(c, list) else [round(c["start"] + i * c["step"], 5) for i in range(c["count"])]
        presets.append({
            "id": p["id"],
            "name": p["name"],
            "note": p.get("note", ""),
            "channels": [
                {"id": f"ch{i}", "name": f"Channel {i}", "freq_mhz": f, "width_khz": p["width_khz"]}
                for i, f in enumerate(freqs, start=1)
            ],
        })
    return presets


def best_window(channels: list[Channel]) -> list[Channel]:
    """The most channels one dongle can hear at once; all of them if they fit."""
    reach = USABLE * SAMPLE_RATES[-1] - 2 * CLEAR_OF_CENTRE_HZ
    best: list[Channel] = []
    for start in channels:
        inside = [c for c in channels if 0 <= c.freq_hz - start.freq_hz <= reach]
        if len(inside) > len(best):
            best = inside
    return best


def capacity(rate: int, spacing_khz: float) -> int:
    """How many channels of this spacing fit in the band, in theory."""
    return int((USABLE * rate - 2 * CLEAR_OF_CENTRE_HZ) // (spacing_khz * 1000))


def plan_tuning(freqs_hz: list[float]) -> tuple[int, float]:
    """Pick the lowest sample rate, and a centre, that cover every channel."""
    low, high = min(freqs_hz), max(freqs_hz)
    for rate in SAMPLE_RATES:
        reach = USABLE / 2 * rate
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
    raise ValueError(f"channels span {(high - low) / 1e6:.2f} MHz; one dongle covers about {USABLE * SAMPLE_RATES[-1] / 1e6:.1f} MHz")
