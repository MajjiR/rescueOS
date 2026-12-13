"""Organized, squelch-triggered NFM voice recorder for RTL-SDR.

Saves each transmission into a date- and frequency-organized folder:
  audio captures/<YYYY-MM-DD>/<freq>MHz_NFM/[<session>/]
with readable, event-tagged filenames:
  001_01-25-30_voice_11.4s_snr51dB.wav
plus a 'transmissions.csv' event log in the same folder.
"""

from __future__ import annotations

import argparse
import csv
import queue
import re
import sys
import threading
import time
from collections import deque
from datetime import datetime
from pathlib import Path
from typing import Deque, List, Optional

try:
    import numpy as np
    from rtlsdr import RtlSdr
except ImportError as exc:
    print(
        f"Missing dependency: {exc}\n"
        "Install with: python -m pip install pyrtlsdr numpy pyrtlsdrlib",
        file=sys.stderr,
    )
    sys.exit(1)

from radio_dsp import NfmDemodulator, classify_transmission, save_wav

SAMPLE_RATE_HZ = 256_000.0
OFFSET_HZ = 64_000.0
CHUNK_IQ = 32_768  # 128 ms per USB read -> exact 2048 audio samples @ 16 kHz


def sanitize_label(label: str) -> str:
    """Keep folder labels Windows-filename safe."""
    cleaned = re.sub(r'[<>:"/\\|?*]+', "_", label.strip())
    return re.sub(r"\s+", "_", cleaned)


def resolve_channel_dir(base_dir: Path, freq_mhz: float, session: Optional[str]) -> Path:
    """Return 'audio captures/<YYYY-MM-DD>/<freq>MHz_NFM[/<session>]'."""
    date_folder = datetime.now().strftime("%Y-%m-%d")
    freq_folder = f"{freq_mhz:.3f}MHz_NFM"
    target = base_dir / date_folder / freq_folder
    if session:
        target = target / sanitize_label(session)
    target.mkdir(parents=True, exist_ok=True)
    return target


def next_clip_index(folder: Path) -> int:
    """Find the next 1-based sequential clip index in a folder."""
    highest = 0
    for wav_file in folder.glob("*.wav"):
        prefix = wav_file.name.split("_", 1)[0]
        if prefix.isdigit():
            highest = max(highest, int(prefix))
    return highest + 1


def build_clip_filename(
    index: int,
    started_at: datetime,
    event_type: str,
    duration_sec: float,
    peak_snr_db: float,
    partial: bool = False,
) -> str:
    """Format an understandable, chronologically sortable WAV filename."""
    time_str = started_at.strftime("%H-%M-%S")
    snr_int = int(round(peak_snr_db))
    suffix = "_partial" if partial else ""
    return f"{index:03d}_{time_str}_{event_type}_{duration_sec:.1f}s_snr{snr_int}dB{suffix}.wav"


def append_event_log(
    folder: Path,
    started_at: datetime,
    filename: str,
    event_type: str,
    duration_sec: float,
    peak_snr_db: float,
    freq_mhz: float,
) -> None:
    """Append one transmission event row to transmissions.csv."""
    log_path = folder / "transmissions.csv"
    write_header = not log_path.exists()
    with log_path.open("a", newline="", encoding="utf-8") as fp:
        writer = csv.writer(fp)
        if write_header:
            writer.writerow(["timestamp", "filename", "event", "duration_sec", "peak_snr_db", "freq_mhz"])
        writer.writerow([
            started_at.isoformat(timespec="seconds"),
            filename,
            event_type,
            f"{duration_sec:.2f}",
            f"{peak_snr_db:.1f}",
            f"{freq_mhz:.4f}",
        ])


class SdrReaderStream:
    """Dedicated USB reader thread feeding IQ chunks into a bounded queue."""

    def __init__(self, freq_mhz: float, gain_db: float) -> None:
        self.sdr = RtlSdr()
        self.freq_mhz = freq_mhz
        self.gain_db = gain_db
        self.queue: queue.Queue[np.ndarray] = queue.Queue(maxsize=32)
        self.stop_event = threading.Event()
        self.errors: List[BaseException] = []
        self._thread: Optional[threading.Thread] = None

    def __enter__(self) -> SdrReaderStream:
        self.sdr.sample_rate = SAMPLE_RATE_HZ
        self.sdr.center_freq = self.freq_mhz * 1e6 - OFFSET_HZ
        self.sdr.gain = self.gain_db
        for _ in range(3):
            self.sdr.read_samples(CHUNK_IQ)
        self._thread = threading.Thread(target=self._reader_loop, daemon=True)
        self._thread.start()
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        self.stop_event.set()
        if self._thread is not None:
            self._thread.join(timeout=1.0)
        self.sdr.close()

    def _reader_loop(self) -> None:
        try:
            while not self.stop_event.is_set():
                samples = self.sdr.read_samples(CHUNK_IQ)
                try:
                    self.queue.put(samples, timeout=0.5)
                except queue.Full:
                    pass
        except BaseException as exc:
            if not self.stop_event.is_set():
                self.errors.append(exc)

    def next_chunk(self, timeout_sec: float = 3.0) -> np.ndarray:
        """Return next IQ chunk or raise any reader thread error."""
        if self.errors:
            raise self.errors[0]
        return self.queue.get(timeout=timeout_sec)


class TransmissionRecorder:
    """Squelch state machine that buffers pre-roll and saves labeled WAV events."""

    def __init__(
        self,
        out_dir: Path,
        freq_mhz: float,
        audio_rate: int,
        noise_floor_db: float,
        squelch_db: float,
        hang_sec: float,
        min_sec: float,
    ) -> None:
        self.out_dir = out_dir
        self.freq_mhz = freq_mhz
        self.audio_rate = audio_rate
        self.noise_floor_db = noise_floor_db
        self.open_thresh_db = noise_floor_db + squelch_db
        self.close_thresh_db = noise_floor_db + max(4.0, squelch_db - 4.0)
        self.min_sec = min_sec

        chunk_sec = CHUNK_IQ / SAMPLE_RATE_HZ
        self.pre_roll: Deque[np.ndarray] = deque(maxlen=max(1, int(round(0.38 / chunk_sec))))
        self.hang_chunks = max(1, int(round(hang_sec / chunk_sec)))
        self.trim_tail_keep = int(round(0.25 / chunk_sec))

        self.recording = False
        self.rec_chunks: List[np.ndarray] = []
        self.started_at = datetime.now()
        self.quiet_streak = 0
        self.peak_snr = 0.0
        self.clip_index = next_clip_index(out_dir)
        self.saved_count = 0

    def feed(self, pwr_db: float, audio: np.ndarray) -> None:
        """Advance squelch state with one audio chunk and save on hang completion."""
        snr_db = pwr_db - self.noise_floor_db

        if not self.recording:
            self.pre_roll.append(audio)
            if pwr_db >= self.open_thresh_db:
                self.recording = True
                self.started_at = datetime.now()
                self.rec_chunks = list(self.pre_roll)
                self.quiet_streak = 0
                self.peak_snr = snr_db
                print(
                    f"[{self.started_at.strftime('%H:%M:%S')}] TX #{self.clip_index:03d} "
                    f"started (SNR +{snr_db:.1f} dB)...",
                    flush=True,
                )
            return

        self.rec_chunks.append(audio)
        self.peak_snr = max(self.peak_snr, snr_db)
        self.quiet_streak = self.quiet_streak + 1 if pwr_db < self.close_thresh_db else 0

        if self.quiet_streak >= self.hang_chunks:
            trim_n = max(0, self.quiet_streak - self.trim_tail_keep)
            if trim_n > 0 and len(self.rec_chunks) > trim_n:
                self.rec_chunks = self.rec_chunks[:-trim_n]
            self.flush(partial=False)

    def flush(self, partial: bool) -> None:
        """Save buffered transmission if longer than min_sec and reset state."""
        if not self.recording or not self.rec_chunks:
            return

        dur_est = sum(len(c) for c in self.rec_chunks) / float(self.audio_rate)
        if dur_est >= self.min_sec:
            event_type = classify_transmission(self.rec_chunks, self.audio_rate)
            fname = build_clip_filename(
                self.clip_index, self.started_at, event_type, dur_est, self.peak_snr, partial=partial
            )
            wav_path = self.out_dir / fname
            dur = save_wav(wav_path, self.rec_chunks, self.audio_rate)
            append_event_log(
                self.out_dir, self.started_at, fname, event_type, dur, self.peak_snr, self.freq_mhz
            )
            self.clip_index += 1
            self.saved_count += 1
            print(
                f"[{datetime.now().strftime('%H:%M:%S')}] SAVED '{wav_path}' "
                f"({event_type}, {dur:.2f}s, peak SNR +{self.peak_snr:.1f} dB)",
                flush=True,
            )
        else:
            print(f"[{datetime.now().strftime('%H:%M:%S')}] Ignored short blip ({dur_est:.2f}s)", flush=True)

        self.recording = False
        self.rec_chunks = []
        self.pre_roll.clear()
        self.quiet_streak = 0


def calibrate_noise_floor(stream: SdrReaderStream, demod: NfmDemodulator, chunks: int = 12) -> float:
    """Measure median silent channel power over ~1.5 seconds."""
    powers = [demod.process_chunk(stream.next_chunk())[0] for _ in range(chunks)]
    return float(np.median(powers))


def parse_args() -> argparse.Namespace:
    """Parse CLI options for frequency, gain, squelch, and folder structure."""
    parser = argparse.ArgumentParser(
        description="Auto-record walkie-talkie transmissions into organized WAV folders."
    )
    parser.add_argument("--freq-mhz", type=float, default=462.125, help="Target frequency in MHz (default: 462.125)")
    parser.add_argument("--gain", type=float, default=14.4, help="Manual RF gain in dB (default: 14.4)")
    parser.add_argument("--squelch-db", type=float, default=12.0, help="Open squelch dB above noise floor (default: 12.0)")
    parser.add_argument("--hang-sec", type=float, default=1.0, help="Hang time after signal drops (default: 1.0s)")
    parser.add_argument("--min-sec", type=float, default=0.5, help="Minimum clip duration to save (default: 0.5s)")
    parser.add_argument("--duration", type=float, default=0.0, help="Auto-exit after S seconds (0 = until Ctrl+C)")
    parser.add_argument("--session", type=str, default=None, help="Optional subfolder label (e.g. walkie_test)")
    parser.add_argument("--out-dir", type=str, default="audio captures", help="Root folder for recordings")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    target_dir = resolve_channel_dir(Path(args.out_dir), args.freq_mhz, args.session)
    demod = NfmDemodulator(sample_rate_hz=SAMPLE_RATE_HZ, offset_hz=OFFSET_HZ)

    recorder: Optional[TransmissionRecorder] = None
    try:
        with SdrReaderStream(args.freq_mhz, args.gain) as stream:
            print(
                f"Listening on {args.freq_mhz:.4f} MHz @ 256 kSPS (gain {args.gain} dB).\n"
                f"Saving to: '{target_dir}'",
                flush=True,
            )
            print("Calibrating silent noise floor (~1.5s)...", flush=True)
            noise_floor_db = calibrate_noise_floor(stream, demod)

            recorder = TransmissionRecorder(
                out_dir=target_dir,
                freq_mhz=args.freq_mhz,
                audio_rate=demod.audio_rate,
                noise_floor_db=noise_floor_db,
                squelch_db=args.squelch_db,
                hang_sec=args.hang_sec,
                min_sec=args.min_sec,
            )
            print(
                f"READY (noise floor {noise_floor_db:.1f} dB, squelch >= {recorder.open_thresh_db:.1f} dB). "
                "Transmit whenever ready (Ctrl+C to stop).",
                flush=True,
            )

            t_start = time.perf_counter()
            while True:
                if args.duration > 0 and (time.perf_counter() - t_start) >= args.duration and not recorder.recording:
                    break
                pwr_db, aud = demod.process_chunk(stream.next_chunk())
                recorder.feed(pwr_db, aud)

    except KeyboardInterrupt:
        print("\nStopped by user.", flush=True)
        if recorder is not None:
            recorder.flush(partial=True)
    finally:
        total = recorder.saved_count if recorder is not None else 0
        print(f"Total audio clips saved: {total}", flush=True)


if __name__ == "__main__":
    main()
