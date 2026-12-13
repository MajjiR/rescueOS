"""Record and transcribe in the terminal, without the dashboard.

    python -m edge.radio.capture                      channels from edge/config/channels.yaml
    python -m edge.radio.capture --freq-mhz 446.00625 one channel, no config
"""

from __future__ import annotations

import argparse
import sys
from dataclasses import replace
from pathlib import Path

from ..clips import DEFAULT_DIR
from ..engine import RadioEngine
from ..stt import MODES
from .channels import DEFAULT_CONFIG, Channel, load_settings
from .source import FileSource


def main() -> None:
    p = argparse.ArgumentParser(description="Record every walkie-talkie transmission as its own clip.")
    p.add_argument("--config", type=Path, default=DEFAULT_CONFIG)
    p.add_argument("--freq-mhz", type=float, help="listen to this one frequency instead of the config")
    p.add_argument("--gain", type=float, help="dongle gain in dB, instead of the config")
    p.add_argument("--stt", choices=MODES, help="speech-to-text, instead of the config")
    p.add_argument("--out", type=Path, default=DEFAULT_DIR, help="where clips go")
    p.add_argument("--duration", type=float, help="stop after this many seconds (default: until Ctrl+C)")
    p.add_argument("--replay", type=Path, help="play a raw rtl_sdr recording instead of using the dongle")
    args = p.parse_args()

    try:
        settings = load_settings(args.config)
        if args.freq_mhz:
            settings = replace(settings, channels=[Channel("ch1", "Walkie", round(args.freq_mhz * 1e6))], rate=None, centre_hz=None)
        rate, centre, heard = settings.tuning()
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))
    if args.gain is not None:
        settings.gain_db = args.gain
    if args.stt:
        settings.stt = args.stt

    engine = RadioEngine(settings, args.out, source=(lambda r, *_: FileSource(args.replay, r)) if args.replay else None)

    @engine.on("status")
    def status(s: dict) -> None:
        print(f"{s['state']} {s['message']}".rstrip(), flush=True)

    @engine.on("clip")
    def clip(c: dict) -> None:
        said = c.get("text") or c.get("sttError") or c.get("reason")
        if c["status"] != "recorded" and said:
            print(f"[{c['startedAt'][11:19]}] {c['channelName']}, {c.get('radioName', 'unknown handset')}: {said}", flush=True)

    print(f"{len(heard)} channel(s) around {centre / 1e6:.4f} MHz at {rate / 1e6:g} MS/s. Clips go to {args.out}. Ctrl+C to stop.")
    engine.run(args.duration)


if __name__ == "__main__":
    main()
