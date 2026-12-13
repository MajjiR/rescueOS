import json

import numpy as np

from edge.clips import read_wav, write_meta, write_wav
from edge.pipeline import clean_waiting
from edge.radio.capture import record
from edge.radio.channels import Channel
from edge.radio.dsp import chunk_samples
from edge.radio.recorder import Recorder

from .fake_radio import chunks, transmit
from .test_clean import words


def metas(root):
    return [json.loads(p.read_text(encoding="utf-8")) for p in sorted(root.rglob("*.json"))]


def test_from_radio_waves_to_clean_speech(tmp_path):
    channel = Channel("a", "Deck A", 446.05e6, lang="kn")
    iq = transmit(5, [(1, 50_000, words(3, 0.3))])
    record(chunks(iq, chunk_samples(256_000)), 256_000, 446.0e6, [Recorder(channel, tmp_path)])
    assert clean_waiting(tmp_path) == 1
    (meta,) = metas(tmp_path)
    assert (meta["status"], meta["channel"], meta["lang"], meta["staticMs"]) == ("cleaned", "a", "kn", 0)
    folder = next(tmp_path.rglob("*.json")).parent
    assert len(read_wav(folder / meta["cleanAudio"])[0]) > 2 * 16_000
    assert (folder / meta["audio"]).exists()  # the original is kept
    assert clean_waiting(tmp_path) == 0  # and it is not done twice


def test_a_broken_clip_does_not_stop_the_others(tmp_path):
    (tmp_path / "1.wav").write_bytes(b"not a wav")
    write_wav(tmp_path / "2.wav", words(2) + 1e-4 * np.random.default_rng(0).standard_normal(32_000), 16_000)
    for n in "12":
        write_meta(tmp_path / f"{n}.json", {"status": "recorded", "audio": f"{n}.wav", "startedAt": n})
    assert clean_waiting(tmp_path) == 2
    assert [m["status"] for m in metas(tmp_path)] == ["rejected", "cleaned"]
