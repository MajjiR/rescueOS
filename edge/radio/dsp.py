"""Narrowband FM receiver: IQ samples in, squelched 16 kHz voice out.

ChannelBank splits one stream of IQ samples into many channels with a single
shared Fourier transform, so adding a channel costs very little. Each channel
then has its own ChannelReceiver.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
from scipy import fft, signal

MID_RATE = 64_000  # each channel is filtered down to this rate, then demodulated
AUDIO_RATE = 16_000
BLOCK_MID = 512  # the squelch decides every 8 ms
BLOCK_AUDIO = BLOCK_MID * AUDIO_RATE // MID_RATE
BLOCK_SEC = BLOCK_MID / MID_RATE
CHUNK_SEC = 0.128  # one read from the dongle
CHUNK_MID = int(MID_RATE * CHUNK_SEC)
SUB_RATE = 2_000  # for the inaudible tones below the voice
HZ = MID_RATE / (2.0 * math.pi)  # radians per sample to Hz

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
    """Open while the channel is well above its own noise floor and somebody is transmitting.

    An FM transmitter sends at a steady strength. Noise, and what a strong handset spills onto
    other channels, jumps about: loud, but nobody talking there.

    The floor follows the channel: it drops quickly and rises slowly, so
    starting up while somebody is talking corrects itself when they stop.
    """

    WARMUP = 64  # blocks, about half a second
    STEADY, STILL_STEADY = 0.35, 0.45  # spread of the strength within a block; noise is about 0.52

    def __init__(self, open_db: float) -> None:
        self.open_db = open_db
        self.close_db = max(4.0, open_db - 4.0)
        self.floor_db: float | None = None
        self.is_open = False
        self._warmup: list[float] = []

    def update(self, power_db: float, spread: float = 0.0) -> bool:
        if self.floor_db is None:
            self._warmup.append(power_db)
            if len(self._warmup) >= self.WARMUP:
                self.floor_db = float(np.percentile(self._warmup, 20))
            return False
        above = power_db - self.floor_db
        self.is_open = (above >= self.close_db and spread < self.STILL_STEADY) if self.is_open else (above >= self.open_db and spread < self.STEADY)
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
    power_db: np.ndarray  # (n,)
    offset_hz: np.ndarray  # (n,) how far the handset is from the channel centre
    sub: np.ndarray  # (n, 16) the signal below 300 Hz, in Hz of deviation


class ChannelBank:
    """Cut many channels out of one wide band, by overlap-save convolution."""

    OVERLAP = 448  # at MID_RATE; makes the transform sizes products of 2, 3 and 5
    SIZE = CHUNK_MID + OVERLAP

    def __init__(self, sample_rate: int, offsets_hz: list[float], widths_khz: list[float]) -> None:
        if sample_rate % MID_RATE:
            raise ValueError(f"sample rate must be a multiple of {MID_RATE}")
        down = sample_rate // MID_RATE
        self.n = self.SIZE * down
        self.chunk = chunk_samples(sample_rate)
        self.window = np.zeros(self.n, dtype=np.complex64)
        self.count = 0
        near = fft.fftfreq(self.SIZE, 1.0 / self.SIZE).astype(np.int64)
        self.shift = [round(o * self.n / sample_rate) for o in offsets_hz]
        self.rounding_hz = [k * sample_rate / self.n - o for k, o in zip(self.shift, offsets_hz)]
        self.bins = [(near + k) % self.n for k in self.shift]
        filters = {}
        for w in set(widths_khz):
            taps = signal.firwin(math.ceil(3.3 * MID_RATE / 2_000) * down + 1, CUTOFF_HZ[w], fs=sample_rate)
            filters[w] = (fft.fft(taps, self.n)[near % self.n] / down).astype(np.complex64)
        self.filters = [filters[w] for w in widths_khz]

    def process(self, iq: np.ndarray) -> list[np.ndarray]:
        """One chunk of IQ in, one chunk at MID_RATE out per channel."""
        self.window = np.concatenate((self.window[self.chunk :], iq.astype(np.complex64)))
        spectrum = fft.fft(self.window, overwrite_x=False)
        out = []
        for shift, bins, response in zip(self.shift, self.bins, self.filters):
            turn = np.exp(-2j * math.pi * (shift * self.chunk * self.count % self.n) / self.n)
            out.append(fft.ifft(spectrum[bins] * response)[self.OVERLAP :] * np.complex64(turn))
        self.count += 1
        return out


class ChannelReceiver:
    """One channel at MID_RATE in, squelched voice out."""

    def __init__(self, squelch_db: float = 12.0, rounding_hz: float = 0.0) -> None:
        self.rounding_hz = rounding_hz
        self.voice = FirDecimator(3_400.0, MID_RATE, MID_RATE // AUDIO_RATE, 1_650.0, np.float64)
        self.below_voice = FirDecimator(300.0, MID_RATE, MID_RATE // SUB_RATE, 600.0, np.float64)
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
        self.held_snr, self.held_power = 0.0, -120.0
        self.held_open = False
        self.before_open = False

    def process(self, z: np.ndarray, noise_db: np.ndarray | float = 0.0) -> Blocks:
        """`noise_db` is band_noise() of the same chunk. A handset close to the dongle lowers the
        noise of every channel while it talks; measured against it, the noise returning is no signal."""
        strength = np.abs(z.reshape(-1, BLOCK_MID))
        power = 10.0 * np.log10(np.mean(strength**2, axis=1) + 1e-12)
        spread = strength.std(axis=1) / (strength.mean(axis=1) + 1e-9)
        level = power - noise_db
        opens = [self.squelch.update(float(p), float(s)) for p, s in zip(level, spread)]
        floor = self.squelch.floor_db
        snr = level - floor if floor is not None else np.zeros(len(power))

        joined = np.concatenate(([self.prev_z], z))
        self.prev_z = z[-1]
        dphi = declick(np.angle(joined[1:] * np.conj(joined[:-1]))).reshape(-1, BLOCK_MID)

        dphi = np.vstack((self.held_dphi, dphi))
        snr = np.concatenate(([self.held_snr], snr))
        power = np.concatenate(([self.held_power], power))
        opens = [self.before_open, self.held_open, *opens]
        self.held_dphi, self.held_snr, self.held_power = dphi[-1].copy(), float(snr[-1]), float(power[-1])
        self.before_open, self.held_open = opens[-2], opens[-1]

        # With no carrier an FM detector puts out static louder than any voice.
        # Mute it here, before the filters, so it cannot smear into the speech.
        # The first and last block of a transmission are part static: mute those too.
        gated = np.zeros((len(dphi) - 1, BLOCK_MID))
        passed = np.zeros(len(gated), dtype=bool)
        means = dphi[:-1].mean(axis=1)
        for i in range(len(gated)):
            if not (opens[i] and opens[i + 1] and opens[i + 2]):
                self.dc = None
                continue
            mean = float(means[i])
            self.dc = mean if self.dc is None else self.dc + 0.02 * (mean - self.dc)
            gated[i] = dphi[i] - self.dc
            passed[i] = True

        audio = self.voice.process(gated.ravel())
        audio, self.shape_state = signal.sosfilt(self.shape, audio, zi=self.shape_state)
        return Blocks(
            audio=audio.reshape(-1, BLOCK_AUDIO),
            open=passed,
            snr_db=snr[:-1],
            power_db=power[:-1],
            offset_hz=means * HZ + self.rounding_hz,
            sub=self.below_voice.process(gated.ravel() * HZ).reshape(len(gated), -1),
        )


def band_noise(iq: np.ndarray) -> np.ndarray:
    """The background across the whole band in dB, for each 8 ms block of one chunk.

    Half the band is always empty, so the middle level is noise even while people talk.
    """
    blocks = iq.reshape(CHUNK_MID // BLOCK_MID, -1, 256)
    blocks = blocks[:, :: max(1, blocks.shape[1] // 8)]
    spectrum = np.abs(fft.fft(blocks * np.hanning(256), axis=2)) ** 2
    return 10.0 * np.log10(np.median(spectrum.mean(axis=1), axis=1) + 1e-12)


def power_spectrum(iq: np.ndarray, bins: int, averages: int = 32) -> np.ndarray:
    """Power in dB across the band, lowest frequency first."""
    step = max(1, len(iq) // bins // averages)
    blocks = iq[: len(iq) // bins * bins].reshape(-1, bins)[::step]
    window = np.hanning(bins)
    spectrum = np.abs(fft.fft(blocks * window, axis=1)) ** 2
    return 10.0 * np.log10(fft.fftshift(spectrum.mean(axis=0)) / np.sum(window) ** 2 + 1e-14)
