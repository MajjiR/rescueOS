import numpy as np
import pytest

from edge import Channel, RadioEngine, Settings, Transcriber
from edge.clips import read_wav, recent
from edge.radio.dsp import chunk_samples
from edge.radio.simulate import chunks, tone, transmit
from edge.radio.source import FileSource, SourceError

A = Channel("a", "Deck A", 446.05e6, lang="kn")
B = Channel("b", "Deck B", 446.10e6)
RATE, CENTRE = 256_000, 446.0e6


class Samples(list):
    dropped = 0

    def close(self):
        pass


def run(tmp_path, iq, channels, source=None):
    settings = Settings(channels, rate=RATE, centre_hz=CENTRE, stt="off")
    source = source or Samples(chunks(iq, chunk_samples(RATE)))
    engine = RadioEngine(settings, tmp_path, Transcriber("off"), source=lambda *_: source)
    engine.run()
    return list(engine.recent)[::-1]  # oldest first


def pitch(tmp_path, clip):
    audio, rate = read_wav((tmp_path / clip["id"]).with_name(clip["audio"]))
    return np.argmax(np.abs(np.fft.rfft(audio))) * rate / len(audio)


def test_one_clip_per_transmission(tmp_path):
    clips = run(tmp_path, transmit(7, [(1, 50_000, tone(1)), (4, 50_000, tone(1.5))]), [A])
    assert [c["durationMs"] for c in clips] == [pytest.approx(1000, abs=60), pytest.approx(1500, abs=60)]
    assert (clips[0]["channel"], clips[0]["lang"], clips[0]["freqMhz"]) == ("a", "kn", 446.05)


def test_a_short_pause_stays_in_one_clip(tmp_path):
    assert len(run(tmp_path, transmit(5, [(1, 50_000, tone(1)), (2.5, 50_000, tone(1))]), [A])) == 1


def test_two_channels_at_the_same_time(tmp_path):
    clips = run(tmp_path, transmit(4, [(1, 50_000, tone(1, 800)), (1, 100_000, tone(1, 1500))]), [A, B])
    assert {c["channel"]: pitch(tmp_path, c) for c in clips} == {"a": pytest.approx(800, abs=5), "b": pytest.approx(1500, abs=5)}


def test_an_echo_on_another_channel_is_not_recorded(tmp_path):
    strong, weak = transmit(4, [(1, 50_000, tone(1, 800))]), transmit(4, [(1, 100_000, tone(1, 800))], noise=0)
    clips = run(tmp_path, strong + 0.1 * weak, [A, B])
    assert [c["channel"] for c in clips] == ["a"]


def test_a_distant_handset_is_not_mistaken_for_an_echo(tmp_path):
    strong, weak = transmit(4, [(1, 50_000, tone(1, 800))]), transmit(4, [(1, 100_000, tone(1, 1500))], noise=0)
    assert len(run(tmp_path, strong + 0.1 * weak, [A, B])) == 2


def test_blips_are_dropped(tmp_path):
    assert run(tmp_path, transmit(3, [(1, 50_000, tone(0.2))]), [A]) == []


def test_two_handsets_on_one_channel(tmp_path):
    iq = transmit(10, [(1, 49_000, tone(1)), (4, 50_700, tone(1)), (7, 49_010, tone(1))])
    clips = run(tmp_path, iq, [A])
    assert [c["radioName"] for c in clips] == ["Radio 1", "Radio 2", "Radio 1"]


def test_unplugging_the_dongle_keeps_the_clip_and_tries_again(tmp_path):
    plugged = iter([True, False])
    states = []

    class Unplugged(Samples):
        def __iter__(self):
            yield from super().__iter__()
            raise SourceError("unplugged")

    def source(*_):
        if next(plugged):
            return Unplugged(chunks(transmit(2, [(1, 50_000, tone(1))]), chunk_samples(RATE)))
        return Samples()

    import edge.engine

    edge.engine.RETRY_SEC, before = 0.01, edge.engine.RETRY_SEC
    try:
        engine = RadioEngine(Settings([A], rate=RATE, centre_hz=CENTRE), tmp_path, Transcriber("off"), source=source)
        engine.on("status", lambda s: states.append(s["state"]))
        engine.run()
    finally:
        edge.engine.RETRY_SEC = before
    assert states == ["listening", "no dongle", "listening", "stopped"]
    assert len(recent(tmp_path, 5)) == 1


def test_replaying_a_raw_recording(tmp_path):
    iq = transmit(3, [(1, 50_000, tone(1))])
    raw = np.empty(len(iq) * 2)
    raw[0::2], raw[1::2] = iq.real, iq.imag
    (tmp_path / "r.cu8").write_bytes(np.clip(raw * 127.5 + 127.5, 0, 255).astype(np.uint8).tobytes())
    assert len(run(tmp_path, None, [A], FileSource(tmp_path / "r.cu8", RATE))) == 1


def test_renaming_a_channel_does_not_interrupt_a_transmission(tmp_path):
    iq = list(chunks(transmit(4, [(1, 50_000, tone(2))]), chunk_samples(RATE)))
    settings = Settings([A], rate=RATE, centre_hz=CENTRE, stt="off")

    class RenamedHalfway(Samples):
        def __iter__(self):
            for i, x in enumerate(super().__iter__()):
                if i == 15:
                    engine.configure(Settings([Channel("a", "Medical", A.freq_hz)], rate=RATE, centre_hz=CENTRE, stt="off"))
                yield x

    engine = RadioEngine(settings, tmp_path, Transcriber("off"), source=lambda *_: RenamedHalfway(iq))
    engine.run()
    (clip,) = engine.recent
    assert clip["channelName"] == "Medical" and clip["durationMs"] == pytest.approx(2000, abs=60)
