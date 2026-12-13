"""Record every transmission on the configured channels.

    python -m edge.radio.capture                      channels from edge/config/channels.yaml
    python -m edge.radio.capture --freq-mhz 446.00625 one channel, no config
"""

from __future__ import annotations

import argparse
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Iterable

import numpy as np

from ..clips import DEFAULT_DIR
from .channels import DEFAULT_CONFIG, Channel, load_channels, plan_tuning
from .dsp import ChannelReceiver
from .recorder import Recorder
from .source import FileSource, RtlSource, SourceError

RETRY_SEC = 3.0


def record(source: Iterable[np.ndarray], rate: int, centre_hz: float, recorders: list[Recorder], until: float | None = None) -> None:
    """Feed every channel until the source ends. Clips in progress are always saved."""
    receivers = [ChannelReceiver(rate, r.channel.freq_hz - centre_hz, r.channel.width_khz, r.channel.squelch_db) for r in recorders]
    dropped = 0
    try:
        for iq in source:
            now = datetime.now().astimezone()
            for receiver, recorder in zip(receivers, recorders):
                talking, saved = bool(recorder.audio), recorder.saved
                recorder.feed(receiver.process(iq), now)
                if recorder.audio and not talking:
                    print(f"[{now:%H:%M:%S}] {recorder.channel.name}: talking...", flush=True)
                if recorder.saved > saved:
                    print(f"[{now:%H:%M:%S}] {recorder.channel.name}: saved", flush=True)
            lost = getattr(source, "dropped", 0)
            if lost > dropped:
                print(f"[{now:%H:%M:%S}] This computer is too slow: lost {lost - dropped} chunk(s) of radio", file=sys.stderr, flush=True)
                dropped = lost
            if until is not None and time.monotonic() >= until:
                return
    finally:
        for recorder in recorders:
            recorder.finish()


def main() -> None:
    p = argparse.ArgumentParser(description="Record every walkie-talkie transmission as its own clip.")
    p.add_argument("--config", type=Path, default=DEFAULT_CONFIG)
    p.add_argument("--freq-mhz", type=float, help="listen to this one frequency instead of the config")
    p.add_argument("--gain", type=float, help="dongle gain in dB, instead of the config")
    p.add_argument("--out", type=Path, default=DEFAULT_DIR, help="where clips go")
    p.add_argument("--duration", type=float, default=0.0, help="stop after this many seconds (0 = until Ctrl+C)")
    p.add_argument("--replay", type=Path, help="play a raw rtl_sdr recording instead of using the dongle")
    args = p.parse_args()

    try:
        gain, channels = load_channels(args.config)
        if args.freq_mhz:
            channels = [Channel("ch1", "Walkie", round(args.freq_mhz * 1e6))]
        rate, centre = plan_tuning([c.freq_hz for c in channels])
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))
    gain = args.gain if args.gain is not None else gain
    recorders = [Recorder(c, args.out) for c in channels]
    until = time.monotonic() + args.duration if args.duration > 0 else None

    print(f"Tuned to {centre / 1e6:.4f} MHz at {rate / 1e6:g} MS/s, gain {gain:g} dB. Clips go to {args.out}")
    for c in channels:
        print(f"  {c.freq_hz / 1e6:.5f} MHz  {c.name}")
    print("Listening. Press Ctrl+C to stop.", flush=True)
    try:
        while until is None or time.monotonic() < until:
            source = None
            try:
                source = FileSource(args.replay, rate) if args.replay else RtlSource(rate, centre, gain)
                record(source, rate, centre, recorders, until)
                break
            except SourceError as exc:
                print(f"Radio problem: {exc}. Trying again in {RETRY_SEC:g} s.", file=sys.stderr, flush=True)
                time.sleep(RETRY_SEC)
            finally:
                if source is not None:
                    source.close()
    except KeyboardInterrupt:
        pass
    print(f"Stopped. {sum(r.saved for r in recorders)} clip(s) saved.")


if __name__ == "__main__":
    main()
