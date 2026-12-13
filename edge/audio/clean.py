"""Clean a radio clip for speech-to-text.

Order matters: remove static bursts, keep the voice band, reduce steady
noise, cut silence at the ends, then set the loudness from the speech alone.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy import signal
from scipy.ndimage import binary_dilation, binary_opening, uniform_filter1d

RATE = 16_000
FRAME = 320  # 20 ms
WINDOW = 1024  # 64 ms, for telling static from voice
TARGET_DB = -20.0  # speech level
CEILING = 0.89  # -1 dBFS
MAX_GAIN_DB = 40.0
MIN_SPEECH_MS = 300
PAD = 8  # frames of silence kept either side, 160 ms


@dataclass
class Cleaned:
    audio: np.ndarray  # 16 kHz mono, empty when nobody spoke
    speech_ms: int
    static_ms: int
    noise_db: float | None  # background against speech, before
    noise_after_db: float | None  # and after


def _frames(x: np.ndarray) -> np.ndarray:
    return x[: len(x) // FRAME * FRAME].reshape(-1, FRAME)


def _level(x: np.ndarray) -> np.ndarray:
    return 10.0 * np.log10(np.mean(_frames(x) ** 2, axis=1) + 1e-10)


def find_static(x: np.ndarray) -> np.ndarray:
    """Frames holding squelch static: loud, and equally strong at every pitch."""
    # 64 ms windows are long enough to see the gaps between a deep voice's harmonics
    padded = np.pad(x, (WINDOW - FRAME) // 2)
    windows = np.lib.stride_tricks.sliding_window_view(padded, WINDOW)[::FRAME]
    bins = np.arange(26, 205)  # 400 to 3200 Hz
    power = np.abs(np.fft.rfft(windows * np.hanning(WINDOW), axis=1)[:, bins]) ** 2 + 1e-12
    power *= bins**2  # undo FM de-emphasis, which tilts the static
    flat = np.exp(np.log(power).mean(axis=1)) / power.mean(axis=1)
    # static averages 0.56 whatever its volume; speech stays well below that for longer than one sound
    level = _level(x)
    static = (uniform_filter1d(flat, 5) > 0.45) & (level > level.max() - 10.0)
    return binary_dilation(binary_opening(static, np.ones(5)), np.ones(5))


def find_speech(x: np.ndarray) -> np.ndarray:
    """Frames holding speech, by level above the clip's own background."""
    level = _level(x)
    audible = level[level > -95.0]
    if not len(audible):
        return np.zeros(len(level), dtype=bool)
    background, loudest = np.percentile(audible, 10), np.percentile(audible, 98)
    if loudest - background < 10.0:
        return np.zeros(len(level), dtype=bool)  # steady sound: a held button and no voice
    threshold = max(background + 6.0, loudest - 30.0)
    return binary_opening(level > threshold, np.ones(2))


def reduce_noise(x: np.ndarray, speech: np.ndarray) -> np.ndarray:
    """Turn down each pitch when it is no louder than the background between words."""
    _, _, spec = signal.stft(x, RATE, nperseg=512, noverlap=384)
    power = np.abs(spec) ** 2
    frame = np.minimum(np.arange(spec.shape[1]) * 128 // FRAME, len(speech) - 1)
    near_speech = binary_dilation(speech, np.ones(5))[frame]
    quiet = ~near_speech & (power.sum(axis=0) > 1e-10)  # muted parts say nothing about the noise
    if quiet.sum() < 10:
        return x
    noise = power[:, quiet].mean(axis=1, keepdims=True)
    gain = np.clip(1.0 - 2.0 * noise / (power + 1e-12), 0.1, 1.0)
    gain = signal.convolve2d(gain, np.ones((3, 3)) / 9.0, mode="same", boundary="symm")
    _, out = signal.istft(spec * gain, RATE, nperseg=512, noverlap=384)
    return out[: len(x)]


def _background_db(x: np.ndarray, speech: np.ndarray, pauses: np.ndarray) -> float:
    """Background level relative to speech level."""
    level = _level(x)
    return float(np.median(level[pauses]) - 10.0 * np.log10(np.mean(10.0 ** (level[speech] / 10.0))))


def clean(x: np.ndarray, rate: int) -> Cleaned:
    if rate != RATE:
        x = signal.resample_poly(x, RATE, rate)
    if len(x) < RATE * MIN_SPEECH_MS // 1000:
        return Cleaned(np.zeros(0), 0, 0, None, None)
    x = np.concatenate((x, np.zeros(-len(x) % FRAME)))

    static = find_static(x)
    static_ms = int(static.sum()) * FRAME * 1000 // RATE
    keep = np.repeat(~static, FRAME)
    x = signal.sosfiltfilt(signal.butter(4, [300.0, 3400.0], "bandpass", fs=RATE, output="sos"), x * keep) * keep

    speech = find_speech(x)
    speech_ms = int(speech.sum()) * FRAME * 1000 // RATE
    if speech_ms < MIN_SPEECH_MS:
        return Cleaned(np.zeros(0), speech_ms, static_ms, None, None)
    pauses = ~binary_dilation(speech, np.ones(5)) & (_level(x) > -95.0)
    before = _background_db(x, speech, pauses) if pauses.any() else None
    x = reduce_noise(x, speech)
    after = _background_db(x, speech, pauses) if pauses.any() else None

    loudness = np.sqrt(np.mean(_frames(x)[speech] ** 2))
    x = x * min(10 ** (TARGET_DB / 20) / loudness, 10 ** (MAX_GAIN_DB / 20))
    # soft limiter: untouched up to half the ceiling, then bends towards it
    knee = CEILING / 2
    over = np.abs(x) > knee
    x[over] = np.sign(x[over]) * (knee + (CEILING - knee) * np.tanh((np.abs(x[over]) - knee) / (CEILING - knee)))

    at = np.flatnonzero(speech)
    start, end = max(0, at[0] - PAD), min(len(speech), at[-1] + 1 + PAD)
    return Cleaned(x[start * FRAME : end * FRAME], speech_ms, static_ms, before, after)
