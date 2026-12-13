"""Narrowband FM receiver: IQ samples in, squelched 16 kHz voice out.

One ChannelReceiver per radio channel. Several can share one stream of IQ
samples, which is how one dongle hears several channels at once.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
from scipy import signal

MID_RATE = 64_000  # each channel is filtered down to this rate, then demodulated
AUDIO_RATE = 16_000
BLOCK_MID = 512  # the squelch decides every 8 ms
BLOCK_AUDIO = BLOCK_MID * AUDIO_RATE // MID_RATE
BLOCK_SEC = BLOCK_MID / MID_RATE
CHUNK_SEC = 0.128  # one read from the dongle

# half-width of the channel filter, by channel spacing
CUTOFF_HZ = {25.0: 9_000.0, 12.5: 6_500.0}


def chunk_samples(sample_rate: float) -> int:
    return int(round(sample_rate * CHUNK_SEC))


class FirDecimator:
    """Low-pass then keep every `down`-th sample, continuous across chunks."""

    def __init__(self, cutoff_hz: float, rate: float, down: int, transition_hz: float, dtype) -> None:
        # 3.3 / transition is the Hamming-window length; a multiple of `down` keeps output aligned
        self.lead = math.ceil(3.3 * rate / transition_hz / down)
        self.down = down
        self.taps = signal.firwin(self.lead * down + 1, cutoff_hz, fs=rate)
        self.tail = np.zeros(self.lead * down, dtype=dtype)

    def process(self, x: np.ndarray) -> np.ndarray:
        padded = np.concatenate((self.tail, x))
        self.tail = padded[-len(self.tail):]
        return signal.upfirdn(self.taps, padded, down=self.down)[self.lead : self.lead + len(x) // self.down]


class Squelch:
    """Open while the channel is well above its own noise floor.

    The floor follows the channel: it drops quickly and rises slowly, so
    starting up while somebody is talking corrects itself when they stop.
    """

    WARMUP = 64  # blocks, about half a second

    def __init__(self, open_db: float) -> None:
        self.open_db = open_db
        self.close_db = max(4.0, open_db - 4.0)
        self.floor_db: float | None = None
        self.is_open = False
        self._warmup: list[float] = []

    def update(self, power_db: float) -> bool:
        if self.floor_db is None:
            self._warmup.append(power_db)
            if len(self._warmup) >= self.WARMUP:
                self.floor_db = float(np.percentile(self._warmup, 20))
            return False
        above = power_db - self.floor_db
        self.is_open = above >= (self.close_db if self.is_open else self.open_db)
        if above < 0:
            self.floor_db += 0.2 * above
        elif not self.is_open:
            self.floor_db += 0.005 * above
        return self.is_open


def declick(dphi: np.ndarray, spike: float = 0.45, neighbour_tol: float = 0.25) -> np.ndarray:
    """Interpolate over isolated one-sample phase jumps."""
    if len(dphi) < 3:
        return dphi
    mean = 0.5 * (dphi[:-2] + dphi[2:])
    bad = (np.abs(dphi[1:-1] - mean) > spike) & (np.abs(dphi[2:] - dphi[:-2]) < neighbour_tol)
    out = dphi.copy()
    out[1:-1][bad] = mean[bad]
    return out


@dataclass
class Blocks:
    """Consecutive 8 ms blocks from one channel."""

    audio: np.ndarray  # (n, BLOCK_AUDIO)
    open: np.ndarray  # (n,) somebody is transmitting
    snr_db: np.ndarray  # (n,)
    freq_error_hz: float  # how far the handset is from the channel centre


class ChannelReceiver:
    def __init__(self, sample_rate: float, offset_hz: float, width_khz: float = 25.0, squelch_db: float = 12.0) -> None:
        if sample_rate % MID_RATE:
            raise ValueError(f"sample rate must be a multiple of {MID_RATE}")
        self.step = -2.0 * math.pi * offset_hz / sample_rate
        self.phase = 0.0
        self.channel = FirDecimator(CUTOFF_HZ[width_khz], sample_rate, int(sample_rate // MID_RATE), 4_000.0, np.complex128)
        self.voice = FirDecimator(3_400.0, MID_RATE, MID_RATE // AUDIO_RATE, 1_650.0, np.float64)
        self.squelch = Squelch(squelch_db)
        self.prev_z = 1.0 + 0.0j
        self.dc: float | None = None  # carrier offset of the current transmission, radians per sample

        # 750 us de-emphasis, then a 300 Hz high-pass that also removes CTCSS tones
        alpha = 1.0 / (1.0 + 750e-6 * AUDIO_RATE)
        self.shape = np.vstack((
            [alpha, 0.0, 0.0, 1.0, alpha - 1.0, 0.0],
            signal.butter(4, 300.0, "highpass", fs=AUDIO_RATE, output="sos"),
        ))
        self.shape_state = np.zeros((len(self.shape), 2))

        # One block is held back so a block can be muted when the next one is closed.
        self.held_dphi = np.zeros(BLOCK_MID)
        self.held_snr = 0.0
        self.held_open = False
        self.before_open = False

    def process(self, iq: np.ndarray) -> Blocks:
        n = np.arange(len(iq))
        z = self.channel.process(iq * np.exp(1j * (self.phase + self.step * n)))
        self.phase = math.fmod(self.phase + self.step * len(iq), 2.0 * math.pi)

        power = 10.0 * np.log10(np.mean(np.abs(z.reshape(-1, BLOCK_MID)) ** 2, axis=1) + 1e-12)
        opens = [self.squelch.update(float(p)) for p in power]
        snr = power - (self.squelch.floor_db if self.squelch.floor_db is not None else power)

        joined = np.concatenate(([self.prev_z], z))
        self.prev_z = z[-1]
        dphi = declick(np.angle(joined[1:] * np.conj(joined[:-1]))).reshape(-1, BLOCK_MID)

        dphi = np.vstack((self.held_dphi, dphi))
        snr = np.concatenate(([self.held_snr], snr))
        opens = [self.before_open, self.held_open, *opens]
        self.held_dphi, self.held_snr = dphi[-1].copy(), float(snr[-1])
        self.before_open, self.held_open = opens[-2], opens[-1]

        # With no carrier an FM detector puts out static louder than any voice.
        # Mute it here, before the filters, so it cannot smear into the speech.
        # The first and last block of a transmission are part static: mute those too.
        gated = np.zeros((len(dphi) - 1, BLOCK_MID))
        passed = np.zeros(len(gated), dtype=bool)
        for i in range(len(gated)):
            if not (opens[i] and opens[i + 1] and opens[i + 2]):
                self.dc = None
                continue
            mean = float(dphi[i].mean())
            self.dc = mean if self.dc is None else self.dc + 0.02 * (mean - self.dc)
            gated[i] = dphi[i] - self.dc
            passed[i] = True

        audio = self.voice.process(gated.ravel())
        audio, self.shape_state = signal.sosfilt(self.shape, audio, zi=self.shape_state)
        return Blocks(
            audio=audio.reshape(-1, BLOCK_AUDIO),
            open=passed,
            snr_db=snr[:-1],
            freq_error_hz=(self.dc or 0.0) * MID_RATE / (2.0 * math.pi),
        )
