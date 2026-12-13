"""Clips on disk. The folder is also the work queue.

Each transmission is a WAV with a JSON file of the same name. The JSON is
written last, so its existence means the WAV is complete. Its `status` says
which step comes next:

    recorded    -> waiting to be cleaned
    cleaned     -> <name>.clean.wav is ready for speech-to-text
    transcribed -> `text` holds the words
    rejected    -> nobody spoke; `reason` says why
"""

from __future__ import annotations

import json
import os
import wave
from pathlib import Path

import numpy as np

DEFAULT_DIR = Path(__file__).parent / "clips"


def write_wav(path: Path, audio: np.ndarray, rate: int) -> None:
    pcm = (np.clip(audio, -1.0, 1.0) * 32767.0).astype("<i2")
    tmp = path.with_suffix(".tmp")
    with wave.open(str(tmp), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm.tobytes())
    os.replace(tmp, path)


def read_wav(path: Path) -> tuple[np.ndarray, int]:
    """16-bit WAV to mono floats in -1..1."""
    with wave.open(str(path), "rb") as w:
        if w.getsampwidth() != 2:
            raise ValueError(f"{path.name}: only 16-bit WAV is supported")
        audio = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float64) / 32768.0
        return audio.reshape(-1, w.getnchannels()).mean(axis=1), w.getframerate()


def write_meta(path: Path, meta: dict) -> None:
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, path)


def read_meta(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def _all(root: Path):
    return root.glob("*/*/*.json")  # date / channel / clip


def recent(root: Path, count: int) -> list[dict]:
    """The latest clips, newest first. `id` is the clip's path without the ending."""
    paths = sorted(_all(root), key=lambda p: (p.parts[-3], p.name), reverse=True)[:count]
    return [{"id": p.relative_to(root).with_suffix("").as_posix(), **read_meta(p)} for p in paths]


def waiting(root: Path, status: str) -> list[tuple[Path, dict]]:
    """Clips at this step, oldest first, as (json path, metadata)."""
    found = []
    for path in _all(root):
        meta = read_meta(path)
        if meta.get("status") == status:
            found.append((path, meta))
    return sorted(found, key=lambda x: x[1]["startedAt"])
