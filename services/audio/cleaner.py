"""Walkie-talkie audio cleaning.

Analog radio audio is narrow-band (about 300-3400 Hz), has a constant hiss, a
click or "squelch tail" when the button is released, and is often quiet. This
module turns a raw recording into 16 kHz mono speech that a speech-to-text
engine hears more clearly.

Steps, in order:
  1. decode to mono float samples (soundfile for wav/flac/ogg, ffmpeg for the rest)
  2. resample to 16 kHz
  3. remove DC offset, band-pass 300-3400 Hz (the range radios carry)
  4. spectral noise reduction, with the noise profile taken from the quietest frames
  5. trim silence and the squelch tail from both ends
  6. normalise loudness to about -3 dBFS, with a soft limiter

Nothing here changes what was said. It only removes what was not speech.
"""
from __future__ import annotations

import io
import shutil
import subprocess
from dataclasses import dataclass, asdict

import numpy as np
import soundfile as sf
from scipy import signal

TARGET_SR = 16_000
FRAME = 320  # 20 ms at 16 kHz


@dataclass
class Report:
    duration_in_s: float
    duration_out_s: float
    snr_in_db: float
    snr_out_db: float
    peak_in_dbfs: float
    peak_out_dbfs: float
    trimmed_start_s: float
    trimmed_end_s: float
    speech_found: bool

    def as_dict(self) -> dict:
        return {k: (round(v, 2) if isinstance(v, float) else v) for k, v in asdict(self).items()}


def decode(data: bytes) -> tuple[np.ndarray, int]:
    """Bytes of any common audio format -> (mono float32 samples, sample rate)."""
    try:
        x, sr = sf.read(io.BytesIO(data), dtype="float32", always_2d=True)
        return x.mean(axis=1), sr
    except Exception:
        pass
    if not shutil.which("ffmpeg"):
        raise ValueError("Could not read this audio, and ffmpeg is not installed to convert it.")
    p = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", "pipe:0", "-f", "f32le", "-ac", "1", "-ar", str(TARGET_SR), "pipe:1"],
        input=data, capture_output=True, timeout=60,
    )
    if p.returncode != 0 or not p.stdout:
        raise ValueError("Could not read this audio: " + p.stderr.decode(errors="ignore")[:200])
    return np.frombuffer(p.stdout, dtype="<f4").copy(), TARGET_SR


def resample(x: np.ndarray, sr: int) -> np.ndarray:
    if sr == TARGET_SR:
        return x
    g = np.gcd(sr, TARGET_SR)
    return signal.resample_poly(x, TARGET_SR // g, sr // g).astype(np.float32)


def bandpass(x: np.ndarray) -> np.ndarray:
    x = x - np.mean(x)
    sos = signal.butter(4, [300, 3400], btype="bandpass", fs=TARGET_SR, output="sos")
    return signal.sosfiltfilt(sos, x).astype(np.float32)


def frame_rms(x: np.ndarray) -> np.ndarray:
    n = len(x) // FRAME
    if n == 0:
        return np.array([float(np.sqrt(np.mean(x**2) + 1e-12))])
    f = x[: n * FRAME].reshape(n, FRAME)
    return np.sqrt(np.mean(f**2, axis=1) + 1e-12)


def snr_db(x: np.ndarray) -> float:
    """Rough speech-to-noise estimate: loud frames against the quietest frames."""
    r = frame_rms(x)
    if len(r) < 8:
        return 0.0
    noise = np.percentile(r, 10)
    speech = np.percentile(r, 90)
    return float(20 * np.log10(speech / noise))


def denoise(x: np.ndarray) -> np.ndarray:
    """Spectral gating. The noise sample is the quietest 15 percent of frames."""
    import noisereduce as nr

    r = frame_rms(x)
    if len(r) < 8:
        return x
    quiet = np.argsort(r)[: max(3, int(len(r) * 0.15))]
    noise = np.concatenate([x[i * FRAME:(i + 1) * FRAME] for i in sorted(quiet)])
    return nr.reduce_noise(
        y=x, sr=TARGET_SR, y_noise=noise, stationary=True, prop_decrease=0.9, n_fft=512,
    ).astype(np.float32)


def trim(x: np.ndarray) -> tuple[np.ndarray, float, float, bool]:
    """Cut leading silence and the trailing squelch tail. Keeps 150 ms of margin."""
    r = frame_rms(x)
    floor = np.percentile(r, 10)
    peak = np.percentile(r, 95)
    thresh = floor + 0.2 * (peak - floor)
    voiced = np.where(r > max(thresh, 1e-4))[0]
    if len(voiced) == 0 or peak < 2e-4:
        return x, 0.0, 0.0, False
    pad = 8  # 160 ms
    a = max(0, voiced[0] - pad) * FRAME
    b = min(len(r), voiced[-1] + 1 + pad) * FRAME
    b = min(b, len(x))
    return x[a:b], float(a / TARGET_SR), float((len(x) - b) / TARGET_SR), True


def normalise(x: np.ndarray, target_dbfs: float = -3.0) -> np.ndarray:
    peak = float(np.max(np.abs(x)) + 1e-9)
    gain = (10 ** (target_dbfs / 20)) / peak
    gain = min(gain, 30.0)  # never boost noise by more than ~30 dB
    y = x * gain
    return np.tanh(y * 1.1) / np.tanh(1.1)  # gentle limiter


def dbfs(x: np.ndarray) -> float:
    return float(20 * np.log10(np.max(np.abs(x)) + 1e-9))


def clean(data: bytes) -> tuple[bytes, Report]:
    """Raw audio bytes in; 16 kHz mono 16-bit WAV bytes and a report out."""
    x, sr = decode(data)
    x = resample(x, sr)
    if len(x) < TARGET_SR // 4:
        raise ValueError("Recording is shorter than a quarter of a second.")
    raw = x
    y = bandpass(x)
    y = denoise(y)
    y, t0, t1, found = trim(y)
    y = normalise(y) if found else y
    buf = io.BytesIO()
    sf.write(buf, y, TARGET_SR, format="WAV", subtype="PCM_16")
    return buf.getvalue(), Report(
        duration_in_s=len(raw) / TARGET_SR,
        duration_out_s=len(y) / TARGET_SR,
        snr_in_db=snr_db(raw),
        snr_out_db=snr_db(y),
        peak_in_dbfs=dbfs(raw),
        peak_out_dbfs=dbfs(y),
        trimmed_start_s=t0,
        trimmed_end_s=t1,
        speech_found=found,
    )
