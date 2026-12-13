import time

import numpy as np
import pytest

from edge import Channel, RadioEngine, Settings, Transcriber, Transcript
from edge.clips import read_meta, read_wav, write_meta, write_wav
from edge.pipeline import clean_waiting
from edge.radio.dsp import CHUNK_SEC, chunk_samples
from edge.radio.simulate import chunks, transmit
from edge.stt import RATE, SttError, split

from .test_capture import Samples
from .test_clean import words

A = Channel("a", "Deck A", 446.05e6, lang="kn")


class FakeStt(Transcriber):
    def __init__(self, fail=False):
        super().__init__("auto")
        self.fail, self.calls = fail, []

    def transcribe(self, audio, lang=None, quick=False):
        self.calls.append((len(audio), lang, quick))
        if self.fail:
            raise SttError("no internet")
        return Transcript("so far" if quick else "all of it", lang, "fake", 1)


class Paced(Samples):
    """Ten times faster than real time: enough for words to arrive while somebody is talking."""

    def __iter__(self):
        for x in super().__iter__():
            time.sleep(CHUNK_SEC / 10)
            yield x


def listen(tmp_path, stt):
    iq = transmit(6, [(1, 50_000, words(4, 0.3))])
    engine = RadioEngine(
        Settings([A], rate=256_000, centre_hz=446.0e6), tmp_path, stt, source=lambda *_: Paced(chunks(iq, chunk_samples(256_000))),
    )
    seen = []
    engine.on("words", lambda w: seen.append(w["text"]))
    engine.on("clip", lambda c: seen.append(c["status"]))
    engine.run()
    return engine, seen


def test_from_radio_waves_to_words(tmp_path):
    engine, seen = listen(tmp_path, FakeStt())
    assert seen[0] == "so far"  # words appear before the clip ends
    assert [s for s in seen if s != "so far"] == ["recorded", "cleaned", "transcribed"]
    (clip,) = engine.recent
    assert (clip["text"], clip["engine"], clip["lang"], clip["staticMs"]) == ("all of it", "fake", "kn", 0)
    folder = (tmp_path / clip["id"]).parent
    assert len(read_wav(folder / clip["cleanAudio"])[0]) > 2 * 16_000
    assert (folder / clip["audio"]).exists()  # the original is kept


def test_a_failed_transcription_can_be_tried_again(tmp_path):
    stt = FakeStt(fail=True)
    engine, _ = listen(tmp_path, stt)
    (clip,) = engine.recent
    assert (clip["status"], clip["sttError"]) == ("cleaned", "no internet")
    stt.fail = False
    again = engine.transcribe(tmp_path / f"{clip['id']}.json")
    assert again["text"] == "all of it" and "sttError" not in again


def test_clips_left_unfinished_are_finished_on_the_next_start(tmp_path):
    listen(tmp_path, Transcriber("off"))
    engine = RadioEngine(Settings([A]), tmp_path, FakeStt(), source=lambda *_: Samples())
    engine.run()
    assert engine.recent[0]["text"] == "all of it"


def test_a_broken_clip_does_not_stop_the_others(tmp_path):
    folder = tmp_path / "2026-01-01" / "ch"
    folder.mkdir(parents=True)
    (folder / "1.wav").write_bytes(b"not a wav")
    write_wav(folder / "2.wav", words(2) + 1e-4 * np.random.default_rng(0).standard_normal(32_000), 16_000)
    for n in "12":
        write_meta(folder / f"{n}.json", {"status": "recorded", "audio": f"{n}.wav", "startedAt": n})
    assert clean_waiting(tmp_path) == 2
    assert [read_meta(folder / f"{n}.json")["status"] for n in "12"] == ["rejected", "cleaned"]


def test_without_internet_the_cloud_is_skipped_for_a_while(monkeypatch):
    stt = Transcriber("auto")
    stt.key = "test"
    tries = []

    def no_internet(*_):
        tries.append(1)
        raise SttError("Sarvam could not be reached")

    monkeypatch.setattr(stt, "_sarvam", no_internet)
    monkeypatch.setattr(stt, "available", lambda: {"cloud": True, "local": True})
    monkeypatch.setattr(stt, "_local", lambda *_: Transcript("local words", "en", "whisper", 1))
    for _ in range(5):
        assert stt.transcribe(np.zeros(16_000)).text == "local words"
    assert len(tries) == 3


def test_cloud_only_never_uses_another_engine(monkeypatch):
    stt = Transcriber("cloud")
    monkeypatch.setattr(stt, "available", lambda: {"cloud": False, "local": True})
    with pytest.raises(SttError):
        stt.transcribe(np.zeros(16_000))


def test_hinted_words_that_may_not_have_been_said_are_marked(monkeypatch):
    """From a real recording: the hint list turned "mic testing" into "stretcher testing"."""
    stt = Transcriber("cloud", ["stretcher", "Room B"])
    monkeypatch.setattr(stt, "available", lambda: {"cloud": True, "local": False})
    monkeypatch.setattr(stt, "_sarvam", lambda audio, lang, vocabulary, timeout: Transcript(
        "This is Room B. Stretcher testing 123." if vocabulary else "This is Room B. Self-testing 123.", "en", "sarvam", 200))
    assert stt.transcribe(np.zeros(16_000)).unsure == ["stretcher"]


def test_long_messages_are_split_in_a_pause():
    """Sarvam refuses clips over 30 seconds."""
    audio = np.random.default_rng(0).standard_normal(70 * RATE)
    audio[22 * RATE : 23 * RATE] = 0
    parts = split(audio)
    assert 22 * RATE <= len(parts[0]) <= 23 * RATE
    assert all(len(p) <= 28 * RATE for p in parts)
    assert np.array_equal(np.concatenate(parts), audio)
