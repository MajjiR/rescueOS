import numpy as np
import pytest

from edge.radio.dsp import ChannelBank, ChannelReceiver, chunk_samples
from edge.radio.identity import Radios, find_tone
from edge.radio.simulate import chunks, tone, transmit

F = 462.125e6


def sub_audio(tone_hz):
    iq = transmit(4, [(0.7, 64_000, tone(3, 600))], tone_hz=tone_hz)
    bank, rx = ChannelBank(256_000, [64_000], [25.0]), ChannelReceiver()
    blocks = [rx.process(bank.process(c)[0]) for c in chunks(iq, chunk_samples(256_000))]
    return np.concatenate([b.sub[b.open].ravel() for b in blocks])


@pytest.mark.parametrize("hz", [67.0, 69.3, 131.8, 250.3])
def test_finds_the_ctcss_tone(hz):
    assert find_tone(sub_audio(hz)) == hz


def test_no_tone_in_noise_or_short_clips():
    rng = np.random.default_rng(0)
    assert find_tone(300 * rng.standard_normal(6_000)) is None
    assert find_tone(500 * np.sin(np.arange(500))) is None


def test_the_same_handset_is_recognised_on_another_channel(tmp_path):
    radios = Radios(tmp_path / "r.json")
    first, _ = radios.heard(F, -1_170, 69.3, "ch1", "t1")
    again, clear = radios.heard(463.125e6, -1_175, None, "ch11", "t2")
    assert again.id == first.id and clear and again.heard == 2


def test_two_handsets_on_one_channel_are_separated():
    radios = Radios()
    a, _ = radios.heard(F, -1_170, None, "ch1", "t")
    b, _ = radios.heard(F, 420, None, "ch1", "t")
    assert a.id != b.id
    assert radios.find(F, 400)[0].id == b.id


def test_a_different_tone_is_a_different_handset():
    radios = Radios()
    a, _ = radios.heard(F, -1_170, 69.3, "ch1", "t")
    b, _ = radios.heard(F, -1_170, 88.5, "ch1", "t")
    assert a.id != b.id
    assert radios.find(F, -1_170)[1] is False  # cannot be sure until the tone is known


def test_names_survive_and_same_name_joins(tmp_path):
    radios = Radios(tmp_path / "r.json")
    a, _ = radios.heard(F, -1_170, None, "ch1", "t")
    b, _ = radios.heard(F, 900, None, "ch1", "t")
    radios.rename(a.id, "Ravi")
    radios.rename(b.id, "ravi")
    (only,) = Radios(tmp_path / "r.json").known
    assert (only.name, only.heard) == ("ravi", 2)
