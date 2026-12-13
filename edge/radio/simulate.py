"""Pretend walkie-talkies: turns audio into the IQ samples a dongle would see."""

import numpy as np

from .dsp import AUDIO_RATE


def tone(sec, hz=1000.0, level=0.5):
    return level * np.sin(2 * np.pi * hz * np.arange(int(sec * AUDIO_RATE)) / AUDIO_RATE)


def transmit(total_sec, talks, rate=256_000, noise=0.01, seed=1, tone_hz=74.4):
    """talks: (start_sec, offset_hz, audio at 16 kHz). Each is sent with a CTCSS tone."""
    rng = np.random.default_rng(seed)
    n = int(total_sec * rate)
    iq = noise * (rng.standard_normal(n) + 1j * rng.standard_normal(n))
    for start, offset, audio in talks:
        m = int(len(audio) / AUDIO_RATE * rate)
        t = np.arange(m) / rate
        voice = np.interp(t, np.arange(len(audio)) / AUDIO_RATE, audio)
        deviation = 4_000 * voice + 500 * np.sin(2 * np.pi * tone_hz * t)
        a = int(start * rate)
        iq[a : a + m] += 0.3 * np.exp(2j * np.pi * (offset * t + np.cumsum(deviation) / rate))
    return iq


def chunks(iq, size):
    for i in range(0, len(iq) - size + 1, size):
        yield iq[i : i + size]
