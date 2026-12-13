"""Pure-NumPy DSP building blocks for narrowband FM walkie-talkie audio."""

from __future__ import annotations

import math
import wave
from pathlib import Path
from typing import List, Tuple

import numpy as np


def design_lowpass_fir(cutoff_hz: float, sample_rate_hz: float, num_taps: int = 129) -> np.ndarray:
    """Design a unity-DC-gain Hamming-windowed sinc low-pass FIR filter."""
    fc = cutoff_hz / sample_rate_hz
    n = np.arange(num_taps) - (num_taps - 1) / 2.0
    taps = np.sinc(2.0 * fc * n) * np.hamming(num_taps)
    taps /= np.sum(taps)
    return taps.astype(np.float64)


class BiquadHighPass:
    """Stateful Direct-Form II transposed 2nd-order Butterworth high-pass filter."""

    def __init__(self, cutoff_hz: float, sample_rate_hz: float, q_factor: float) -> None:
        w0 = 2.0 * math.pi * cutoff_hz / sample_rate_hz
        cos_w0 = math.cos(w0)
        alpha = math.sin(w0) / (2.0 * q_factor)
        a0 = 1.0 + alpha

        self.b0 = ((1.0 + cos_w0) / 2.0) / a0
        self.b1 = (-(1.0 + cos_w0)) / a0
        self.b2 = ((1.0 + cos_w0) / 2.0) / a0
        self.a1 = (-2.0 * cos_w0) / a0
        self.a2 = (1.0 - alpha) / a0
        self.z1 = 0.0
        self.z2 = 0.0

    def process(self, samples: np.ndarray) -> np.ndarray:
        """Filter a 1D float64 array while preserving state across chunks."""
        out = np.empty_like(samples)
        b0, b1, b2, a1, a2 = self.b0, self.b1, self.b2, self.a1, self.a2
        z1, z2 = self.z1, self.z2
        for i in range(len(samples)):
            xi = float(samples[i])
            yi = b0 * xi + z1
            z1 = b1 * xi - a1 * yi + z2
            z2 = b2 * xi - a2 * yi
            out[i] = yi
        self.z1 = z1
        self.z2 = z2
        return out


def declick_phase_diff(
    dphi: np.ndarray,
    spike_thresh: float = 0.45,
    neighbor_tol: float = 0.25,
) -> np.ndarray:
    """Interpolate isolated 1-sample phase-jump glitches before audio filtering."""
    if len(dphi) < 3:
        return dphi
    out = dphi.copy()
    avg_nb = 0.5 * (out[:-2] + out[2:])
    span_nb = np.abs(out[2:] - out[:-2])
    spikes = (np.abs(out[1:-1] - avg_nb) > spike_thresh) & (span_nb < neighbor_tol)
    if np.any(spikes):
        idx = np.where(spikes)[0] + 1
        out[idx] = avg_nb[idx - 1]
    return out


class NfmDemodulator:
    """Stateful streaming NFM demodulator: 256 kSPS complex IQ -> 16 kHz voice."""

    def __init__(
        self,
        sample_rate_hz: float = 256_000.0,
        offset_hz: float = 64_000.0,
    ) -> None:
        self.fs = sample_rate_hz
        self.offset_hz = offset_hz
        self.decim1 = 4  # 256,000 -> 64,000 Hz
        self.decim2 = 4  # 64,000 -> 16,000 Hz
        self.mid_rate = sample_rate_hz / self.decim1
        self.audio_rate = int(sample_rate_hz // (self.decim1 * self.decim2))

        self.h_ch = design_lowpass_fir(9_000.0, self.fs, num_taps=129)
        self.h_aud = design_lowpass_fir(3_400.0, self.mid_rate, num_taps=129)

        self.iq_tail = np.zeros(len(self.h_ch) - 1, dtype=np.complex128)
        self.aud_tail = np.zeros(len(self.h_aud) - 1, dtype=np.float64)
        self.prev_z = np.complex128(1.0 + 0.0j)
        self.prev_dphi = 0.0
        self.sample_index = 0

        # 750 us FM de-emphasis at 16 kHz reduces high-frequency FM hiss.
        dt = 1.0 / self.audio_rate
        tau = 750e-6
        self.deemph_alpha = dt / (tau + dt)
        self.deemph_prev = 0.0

        # 4th-order Butterworth high-pass @ 300 Hz (~48 dB rejection at 75 Hz CTCSS).
        self.hp_stage1 = BiquadHighPass(300.0, self.audio_rate, q_factor=0.5411961)
        self.hp_stage2 = BiquadHighPass(300.0, self.audio_rate, q_factor=1.3065630)

    def process_chunk(self, iq: np.ndarray) -> Tuple[float, np.ndarray]:
        """Return (channel_power_db, clean_16khz_float_audio) for one IQ chunk."""
        n = len(iq)
        idx = self.sample_index + np.arange(n, dtype=np.float64)
        self.sample_index = (self.sample_index + n) % int(self.fs)

        # Mix +offset_hz down to 0 Hz so the RTL-SDR DC spike stays 64 kHz away.
        mixer = np.exp(-1j * 2.0 * math.pi * (self.offset_hz / self.fs) * idx)
        shifted = iq * mixer

        padded_iq = np.concatenate((self.iq_tail, shifted))
        self.iq_tail = shifted[-(len(self.h_ch) - 1) :]
        z = np.convolve(padded_iq, self.h_ch, mode="valid")[:: self.decim1]

        ch_power_db = float(10.0 * np.log10(np.mean(np.abs(z) ** 2) + 1e-12))

        z_ext = np.concatenate(([self.prev_z], z))
        self.prev_z = z[-1]
        dphi = np.angle(z_ext[1:] * np.conj(z_ext[:-1]))

        dphi_ext = np.concatenate(([self.prev_dphi], dphi))
        dphi_clean = declick_phase_diff(dphi_ext)[1:]
        self.prev_dphi = float(dphi_clean[-1])

        padded_aud = np.concatenate((self.aud_tail, dphi_clean))
        self.aud_tail = dphi_clean[-(len(self.h_aud) - 1) :]
        aud = np.convolve(padded_aud, self.h_aud, mode="valid")[:: self.decim2]

        deemph = self._apply_deemphasis(aud)
        clean = self.hp_stage2.process(self.hp_stage1.process(deemph))
        return ch_power_db, clean

    def _apply_deemphasis(self, samples: np.ndarray) -> np.ndarray:
        out = np.empty_like(samples)
        alpha = self.deemph_alpha
        y_prev = self.deemph_prev
        for i in range(len(samples)):
            y_prev = y_prev + alpha * (float(samples[i]) - y_prev)
            out[i] = y_prev
        self.deemph_prev = y_prev
        return out


def classify_transmission(audio_chunks: List[np.ndarray], sample_rate: int) -> str:
    """Classify a captured clip as 'blip', 'voice', or 'carrier'."""
    audio = np.concatenate(audio_chunks)
    duration_sec = len(audio) / float(sample_rate)
    if duration_sec < 1.0:
        return "blip"
    # Pre-normalized voice deviation has bursts well above silent-carrier noise.
    p95 = float(np.percentile(np.abs(audio), 95))
    return "voice" if p95 >= 0.012 else "carrier"


def save_wav(path: Path, audio_chunks: List[np.ndarray], sample_rate: int) -> float:
    """Concatenate, peak-normalize, and write 16-bit mono WAV; return duration (s)."""
    audio = np.concatenate(audio_chunks)
    peak = float(np.max(np.abs(audio)))
    if peak > 1e-6:
        audio = audio * (0.85 / peak)
    pcm = np.clip(audio * 32767.0, -32767.0, 32767.0).astype(np.int16)

    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm.tobytes())

    return len(pcm) / float(sample_rate)
