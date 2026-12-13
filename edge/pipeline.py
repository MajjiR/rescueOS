"""Clean clips as the recorder saves them. Run it next to the capture command.

    python -m edge.pipeline              keep watching
    python -m edge.pipeline --once       clean what is there, then stop
    python -m edge.pipeline --file a.wav clean one WAV to a.clean.wav
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

from .audio.clean import RATE, clean
from .clips import DEFAULT_DIR, read_wav, waiting, write_meta, write_wav


def clean_file(path: Path) -> dict:
    """Write <name>.clean.wav beside the clip and return what to add to its JSON."""
    started = time.perf_counter()
    result = clean(*read_wav(path))
    info = {"speechMs": result.speech_ms, "staticMs": result.static_ms, "cleanMs": round((time.perf_counter() - started) * 1000)}
    if not len(result.audio):
        return {"status": "rejected", "reason": "no speech", **info}
    out = path.with_suffix(".clean.wav")
    write_wav(out, result.audio, RATE)
    if result.noise_db is not None:
        info |= {"noiseDb": round(result.noise_db, 1), "noiseAfterDb": round(result.noise_after_db, 1)}
    return {"status": "cleaned", "cleanAudio": out.name, **info}


def clean_waiting(root: Path) -> int:
    """Clean every new clip. One bad clip never blocks the rest."""
    clips = waiting(root, "recorded")
    for path, meta in clips:
        try:
            update = clean_file(path.with_name(meta["audio"]))
        except Exception as exc:
            update = {"status": "rejected", "reason": f"could not be cleaned: {exc}"}
        write_meta(path, {**meta, **update})
        print(f"{meta.get('channelName')} {path.stem}: {update['status']} {update.get('reason', '')}".rstrip(), flush=True)
    return len(clips)


def main() -> None:
    p = argparse.ArgumentParser(description="Clean radio clips for speech-to-text.")
    p.add_argument("--clips", type=Path, default=DEFAULT_DIR)
    p.add_argument("--once", action="store_true", help="stop when nothing is waiting")
    p.add_argument("--file", type=Path, help="clean one WAV file")
    args = p.parse_args()
    if args.file:
        try:
            print(clean_file(args.file))
        except (OSError, EOFError, ValueError) as exc:
            sys.exit(f"Cannot read {args.file}: {exc}")
        return
    if args.once:
        print(f"{clean_waiting(args.clips)} clip(s) processed.")
        return
    print(f"Watching {args.clips}. Press Ctrl+C to stop.", flush=True)
    try:
        while True:
            clean_waiting(args.clips)
            time.sleep(0.5)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
