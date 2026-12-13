import numpy as np
import pytest

from edge.radio.dsp import AUDIO_RATE, BLOCK_SEC, ChannelReceiver, Squelch, chunk_samples

from .fake_radio import chunks, tone, transmit


def receive(iq, rate, offset, **kw):
    rx = ChannelReceiver(rate, offset, **kw)
    out = [rx.process(c) for c in chunks(iq, chunk_samples(rate))]
    return np.concatenate([b.audio for b in out]), np.concatenate([b.open for b in out]), out


def strongest_hz(audio):
    spectrum = np.abs(np.fft.rfft(audio * np.hanning(len(audio))))
    return np.argmax(spectrum) * AUDIO_RATE / len(audio), spectrum


@pytest.mark.parametrize("rate", [256_000, 1_024_000])
def test_hears_the_tone_and_removes_ctcss(rate):
    audio, opened, _ = receive(transmit(3, [(1, 64_000, tone(1))], rate), rate, 64_000)
    hz, spectrum = strongest_hz(audio[opened].ravel())
    assert hz == pytest.approx(1000, abs=5)
    ctcss = spectrum[int(75 * opened.sum() * BLOCK_SEC)]
    assert ctcss < spectrum.max() / 100


def test_opens_only_while_someone_talks():
    _, opened, _ = receive(transmit(4, [(1, 64_000, tone(1.5))]), 256_000, 64_000)
    assert opened.sum() * BLOCK_SEC == pytest.approx(1.5, abs=0.05)
    assert np.flatnonzero(opened)[0] * BLOCK_SEC == pytest.approx(1, abs=0.05)


def test_no_static_before_or_after_the_voice():
    """The bug in the first recordings: bursts of static far louder than the voice."""
    audio, opened, _ = receive(transmit(3, [(1, 64_000, tone(1))]), 256_000, 64_000)
    voice = np.abs(audio[opened]).max()
    assert voice > 0
    assert np.abs(audio[:, :]).max() < 1.5 * np.median(np.abs(audio[opened]).max(axis=1))


def test_reports_how_far_off_frequency_the_handset_is():
    _, _, out = receive(transmit(3, [(1, 64_000 - 1_600, tone(2))]), 256_000, 64_000)
    assert out[-3].freq_error_hz == pytest.approx(-1_600, abs=150)


def test_neighbouring_channel_is_not_heard():
    _, opened, _ = receive(transmit(3, [(1, 89_000, tone(1))]), 256_000, 64_000)
    assert not opened.any()


def test_squelch_recovers_when_started_during_a_transmission():
    squelch = Squelch(12)
    for p in [-10.0] * 200 + [-60.0] * 200:
        assert not squelch.update(p)
    assert squelch.update(-10.0)
