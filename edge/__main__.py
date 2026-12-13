"""Start listening and open the dashboard:  python -m edge"""

from __future__ import annotations

import argparse
import json
import os
import secrets
import socket
import sys
from pathlib import Path

from .clips import DEFAULT_DIR, read_wav, recent
from .engine import RadioEngine
from .radio.channels import DEFAULT_CONFIG, Settings, load_settings
from .radio.identity import Radios
from .radio.source import DemoSource
from .server import LOCAL, Dashboard


def access_key(path: Path) -> str:
    """EAR_KEY, or one made up the first time and kept."""
    if key := os.environ.get("EAR_KEY", "").strip():
        return key
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(secrets.token_urlsafe(16), encoding="utf-8")
    return path.read_text(encoding="utf-8").strip()


def own_address() -> str:
    """This computer's address on the network. Nothing is sent to find it."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("10.255.255.255", 1))
            return s.getsockname()[0]
        except OSError:
            return socket.gethostname()


def main() -> None:
    p = argparse.ArgumentParser(prog="python -m edge", description="Listen to walkie-talkies and show what is said.")
    p.add_argument("--config", type=Path, help="start from this file instead of the last dashboard settings")
    p.add_argument("--clips", type=Path, default=DEFAULT_DIR, help="where recordings go")
    p.add_argument("--port", type=int, default=8730)
    p.add_argument("--host", default="127.0.0.1", help="0.0.0.0 lets other computers connect, with a key")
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

    shared = args.host not in LOCAL
    key = access_key(args.clips / "access-key") if shared else ""
    try:
        dashboard = Dashboard(engine, args.host, args.port, save_to=saved, key=key)
    except OSError as exc:
        sys.exit(f"Port {args.port} is in use ({exc}). Is the dashboard already running? Otherwise try --port.")
    dashboard.start()
    print(f"Dashboard: http://127.0.0.1:{args.port}   (Ctrl+C to stop)", flush=True)
    if shared:
        there = f"http://{own_address()}:{args.port}"
        print(f"From another computer: {there}/?key={key}\nFrom Python:           Ear({there!r}, key={key!r})")
        print("Whoever has the key can hear the recordings and change settings.", flush=True)
    engine.on("rescue", lambda s: print(f"RescueOS {s['state']} {s['message']}".rstrip(), flush=True))
    engine.on("status", lambda s: print(f"{s['state']} {s['message']}".rstrip(), flush=True))
    engine.run()
    dashboard.stop()


if __name__ == "__main__":
    main()
