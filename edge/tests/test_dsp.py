import numpy as np
import pytest

from edge.radio.dsp import AUDIO_RATE, BLOCK_SEC, ChannelBank, ChannelReceiver, Squelch, band_noise, chunk_samples

from edge.radio.simulate import chunks, tone, transmit


def receive(iq, rate, offset, **kw):
    bank = ChannelBank(rate, [offset], [25.0])
    rx = ChannelReceiver(rounding_hz=bank.rounding_hz[0], **kw)
    out = [rx.process(bank.process(c)[0]) for c in chunks(iq, chunk_samples(rate))]
    return np.concatenate([b.audio for b in out]), np.concatenate([b.open for b in out]), out


def strongest_hz(audio):
    spectrum = np.abs(np.fft.rfft(audio * np.hanning(len(audio))))
    return np.argmax(spectrum) * AUDIO_RATE / len(audio), spectrum


@pytest.mark.parametrize("rate", [256_000, 1_024_000, 2_048_000])
def test_hears_the_tone_and_removes_ctcss(rate):
    audio, opened, _ = receive(transmit(3, [(1, 64_000, tone(1))], rate), rate, 64_000)
    hz, spectrum = strongest_hz(audio[opened].ravel())
    assert hz == pytest.approx(1000, abs=5)
    ctcss = spectrum[int(74.4 * opened.sum() * BLOCK_SEC)]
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
    _, opened, out = receive(transmit(3, [(1, 64_000 - 1_600, tone(2))]), 256_000, 64_000)
    offset = np.concatenate([b.offset_hz for b in out])[opened]
    assert np.median(offset) == pytest.approx(-1_600, abs=10)


def test_neighbouring_channel_is_not_heard():
    _, opened, _ = receive(transmit(3, [(1, 89_000, tone(1))]), 256_000, 64_000)
    assert not opened.any()


def test_squelch_recovers_when_started_during_a_transmission():
    squelch = Squelch(12)
    for p in [-10.0] * 200 + [-60.0] * 200:
        assert not squelch.update(p)
    assert squelch.update(-10.0)


def test_a_handset_held_close_does_not_open_the_other_channels():
    """It pushes the dongle's noise down on every channel; the noise coming back is nobody talking."""
    rate, used, idle = 2_048_000, 64_000, [164_000, 364_000, -536_000]
    talk = transmit(6, [(2, used, tone(2))], rate, noise=0.0)
    noise = transmit(6, [], rate, noise=0.01)
    noise[2 * rate : 4 * rate] *= 10 ** (-15 / 20)
    bank = ChannelBank(rate, [used, *idle], [25.0] * 4)
    receivers = [ChannelReceiver() for _ in bank.shift]
    opened = np.zeros(4)
    for iq in chunks(talk + noise, chunk_samples(rate)):
        levels = bank.process(iq)
        noise_db = band_noise(iq)
        opened += [rx.process(z, noise_db).open.sum() * BLOCK_SEC for rx, z in zip(receivers, levels)]
    assert opened[0] == pytest.approx(2, abs=0.05)
    assert not opened[1:].any()


def test_noise_spilling_onto_a_channel_is_nobody_talking():
    """Loud bursts of noise, as a strong handset makes on its neighbours."""
    iq = transmit(4, [], noise=0.01)
    burst = transmit(4, [], noise=0.2, seed=2)
    iq[256_000 : 2 * 256_000] += burst[256_000 : 2 * 256_000]
    _, opened, _ = receive(iq, 256_000, 64_000)
    assert not opened.any()


def test_a_weak_handset_is_still_heard():
    iq = transmit(4, [(1, 64_000, tone(2))], noise=0.09)  # about 17 dB over the noise
    _, opened, out = receive(iq, 256_000, 64_000)
    snr = np.concatenate([b.snr_db for b in out])[opened]
    assert np.median(snr) < 20
    assert opened.sum() * BLOCK_SEC == pytest.approx(2, abs=0.1)
