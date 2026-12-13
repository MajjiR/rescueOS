import numpy as np
import pytest
from scipy import signal

from edge.audio.clean import clean

RATE = 16_000
rng = np.random.default_rng(3)


def words(sec, level=0.1):
    """Speech-like: a buzzing voice that stops and starts about three times a second."""
    t = np.arange(int(sec * RATE)) / RATE
    buzz = sum(np.sin(2 * np.pi * 150 * k * t) / k for k in range(3, 20))
    return level * buzz * (np.sin(2 * np.pi * 1.5 * t) > 0)


def static(sec, level=0.25):
    """White noise through 750 us de-emphasis, as the receiver makes it."""
    a = 1 / (1 + 750e-6 * RATE)
    x = signal.lfilter([a], [1, a - 1], rng.standard_normal(int(sec * RATE)))
    return level * x / x.std()


def hiss(x, level=0.001):
    return x + level * rng.standard_normal(len(x))


def speech_db(x):
    frames = x[: len(x) // 320 * 320].reshape(-1, 320)
    level = 10 * np.log10((frames**2).mean(axis=1) + 1e-12)
    return 10 * np.log10(np.mean(10 ** (level[level > level.max() - 15] / 10)))


def test_static_bursts_are_removed_and_the_voice_stays():
    result = clean(np.concatenate((static(0.4), hiss(words(3)), static(0.5), hiss(words(2)), static(0.3))), RATE)
    assert result.static_ms == pytest.approx(1200, abs=150)
    assert result.speech_ms == pytest.approx(2500, abs=300)


def test_voice_alone_is_not_mistaken_for_static():
    assert clean(hiss(words(3)), RATE).static_ms == 0


@pytest.mark.parametrize("level", [0.005, 0.05, 0.3])
def test_quiet_and_loud_speakers_end_up_equally_loud(level):
    result = clean(hiss(words(3, level), level / 100), RATE)
    assert speech_db(result.audio) == pytest.approx(-20, abs=1.5)
    assert np.abs(result.audio).max() < 0.9


def test_background_noise_is_reduced():
    result = clean(hiss(words(4), 0.005), RATE)
    assert result.noise_after_db < result.noise_db - 8


@pytest.mark.parametrize("x", [np.zeros(0), np.zeros(RATE), static(1), hiss(np.zeros(2 * RATE))])
def test_clips_without_speech_give_nothing(x):
    assert len(clean(x, RATE).audio) == 0


def test_other_sample_rates_are_accepted():
    x = signal.resample_poly(hiss(words(2)), 3, 1)
    assert len(clean(x, 48_000).audio) == pytest.approx(2 * RATE, abs=0.5 * RATE)
