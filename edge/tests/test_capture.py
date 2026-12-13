import numpy as np
import pytest

from edge.clips import read_wav, waiting
from edge.radio.capture import record
from edge.radio.channels import Channel
from edge.radio.dsp import chunk_samples
from edge.radio.recorder import Recorder
from edge.radio.source import FileSource, SourceError

from .fake_radio import chunks, tone, transmit

A = Channel("a", "Deck A", 446.05e6, lang="kn")
B = Channel("b", "Deck B", 446.10e6)


def run(tmp_path, iq, channels, rate=256_000, centre=446.0e6, **kw):
    record(chunks(iq, chunk_samples(rate)), rate, centre, [Recorder(c, tmp_path, **kw) for c in channels])
    return waiting(tmp_path, "recorded")


def test_one_clip_per_transmission(tmp_path):
    iq = transmit(7, [(1, 50_000, tone(1)), (4, 50_000, tone(1.5))])
    clips = run(tmp_path, iq, [A])
    assert [m["durationMs"] for _, m in clips] == [pytest.approx(1000, abs=60), pytest.approx(1500, abs=60)]
    path, meta = clips[0]
    assert (meta["channel"], meta["lang"], meta["freqMhz"]) == ("a", "kn", 446.05)
    audio, rate = read_wav(path.with_name(meta["audio"]))
    assert rate == 16_000 and np.abs(audio).max() == pytest.approx(0.85, abs=0.01)


def test_a_short_pause_stays_in_one_clip(tmp_path):
    iq = transmit(5, [(1, 50_000, tone(1)), (2.5, 50_000, tone(1))])
    assert len(run(tmp_path, iq, [A])) == 1


def test_two_channels_at_the_same_time(tmp_path):
    iq = transmit(4, [(1, 50_000, tone(1, 800)), (1, 100_000, tone(1, 1500))])
    clips = run(tmp_path, iq, [A, B])
    heard = {}
    for path, meta in clips:
        audio, rate = read_wav(path.with_name(meta["audio"]))
        heard[meta["channel"]] = np.argmax(np.abs(np.fft.rfft(audio))) * rate / len(audio)
    assert heard == {"a": pytest.approx(800, abs=5), "b": pytest.approx(1500, abs=5)}


def test_blips_are_dropped(tmp_path):
    assert run(tmp_path, transmit(3, [(1, 50_000, tone(0.2))]), [A]) == []


def test_a_stuck_button_is_split(tmp_path):
    clips = run(tmp_path, transmit(6, [(1, 50_000, tone(4))]), [A], max_sec=2)
    assert len(clips) == 2


def test_unplugging_the_dongle_keeps_the_clip(tmp_path):
    def unplugged():
        yield from chunks(transmit(2, [(1, 50_000, tone(1))]), chunk_samples(256_000))
        raise SourceError("unplugged")

    with pytest.raises(SourceError):
        record(unplugged(), 256_000, 446.0e6, [Recorder(A, tmp_path)])
    assert len(waiting(tmp_path, "recorded")) == 1


def test_replaying_a_raw_recording(tmp_path):
    iq = transmit(3, [(1, 50_000, tone(1))])
    raw = np.empty(len(iq) * 2)
    raw[0::2], raw[1::2] = iq.real, iq.imag
    (tmp_path / "r.cu8").write_bytes(np.clip(raw * 127.5 + 127.5, 0, 255).astype(np.uint8).tobytes())
    record(FileSource(tmp_path / "r.cu8", 256_000), 256_000, 446.0e6, [Recorder(A, tmp_path)])
    assert len(waiting(tmp_path, "recorded")) == 1
