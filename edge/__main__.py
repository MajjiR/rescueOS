"""Start listening and open the dashboard:  python -m edge"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .clips import DEFAULT_DIR, read_wav, recent
from .engine import RadioEngine
from .radio.channels import DEFAULT_CONFIG, Settings, load_settings
from .radio.identity import Radios
from .radio.source import DemoSource
from .server import LOCAL, Dashboard


def main() -> None:
    p = argparse.ArgumentParser(prog="python -m edge", description="Listen to walkie-talkies and show what is said.")
    p.add_argument("--config", type=Path, help="start from this file instead of the last dashboard settings")
    p.add_argument("--clips", type=Path, default=DEFAULT_DIR, help="where recordings go")
    p.add_argument("--port", type=int, default=8730)
    p.add_argument("--host", default="127.0.0.1", help="0.0.0.0 lets other devices on the network open the dashboard")
    p.add_argument("--demo", action="store_true", help="no dongle: simulated handsets replay your recorded clips")
    args = p.parse_args()

    saved = args.clips / "settings.json"
    try:
        if args.config is None and saved.exists():
            settings = Settings.from_dict(json.loads(saved.read_text(encoding="utf-8")))
        else:
            settings = load_settings(args.config or DEFAULT_CONFIG)
    except (OSError, ValueError) as exc:
        sys.exit(f"Cannot use the settings: {exc}")

    if args.demo:
        voices = [read_wav(args.clips / Path(c["id"]).parent / c["cleanAudio"])[0] for c in recent(args.clips, 50) if c.get("cleanAudio")]
        if not voices:
            sys.exit("The demo replays your own recordings, and there are none yet. Record one with the dongle first.")
        demo = args.clips / "demo"  # kept apart from real recordings
        settings.stt = "off"  # it repeats for ever, and the cloud charges per clip; turn it on in the dashboard
        engine = RadioEngine(settings, demo, radios=Radios(), source=lambda rate, centre, _, channels: DemoSource(rate, centre, channels, voices))
        saved = demo / "settings.json"
    else:
        engine = RadioEngine(settings, args.clips)

    try:
        dashboard = Dashboard(engine, args.host, args.port, save_to=saved)
    except OSError as exc:
        sys.exit(f"Port {args.port} is in use ({exc}). Is the dashboard already running? Otherwise try --port.")
    if args.host not in LOCAL:
        print("Anyone on this network can now hear the recordings and change settings.")
    dashboard.start()
    print(f"Dashboard: {dashboard.url}   (Ctrl+C to stop)", flush=True)
    engine.on("status", lambda s: print(f"{s['state']} {s['message']}".rstrip(), flush=True))
    engine.run()
    dashboard.stop()


if __name__ == "__main__":
    main()
