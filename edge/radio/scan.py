"""Multi-band baseline-subtracted walkie-talkie frequency finder for RTL-SDR.

First-principles design:
- Sweeps all common walkie-talkie bands (27 MHz, 49 MHz, 136-174 MHz VHF,
  400-480 MHz UHF) in wide ~1.6 MHz FFT hops instead of slow 12.5 kHz steps.
- Uses a 1024-point FFT (~2 kHz/bin @ 2.048 MSPS) averaged across 8 blocks and
  smoothed across a ~6 kHz channel window so narrow 1-bin clock spurs are
  suppressed while real 6-12.5 kHz analog walkie-talkie carriers stand out.
- Captures a 3-sweep max-hold baseline so intermittent local interference is
  ignored, and flushes stale USB buffer samples after every PLL retune.

Run from the repository root:  python -m edge.radio.scan
Put the frequency it finds in edge/config/channels.yaml.
"""

from __future__ import annotations

import argparse
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Tuple

try:
    import numpy as np
    from rtlsdr import RtlSdr
except ImportError as exc:
    print(
        f"Missing dependency: {exc}\n"
        "Run: pip install -r edge/requirements.txt",
        file=sys.stderr,
    )
    sys.exit(1)

DEFAULT_BANDS_MHZ: List[Tuple[float, float]] = [
    (26.8, 27.6),
    (49.5, 50.1),
    (136.0, 174.0),
    (400.0, 480.0),
]


def build_hop_centers(bands_mhz: List[Tuple[float, float]], step_hz: float) -> List[float]:
    """Return center frequencies covering all requested bands with overlap."""
    centers: List[float] = []
    for start_mhz, stop_mhz in bands_mhz:
        start_hz = start_mhz * 1e6
        stop_hz = stop_mhz * 1e6
        if stop_hz - start_hz <= step_hz:
            centers.append((start_hz + stop_hz) / 2.0)
            continue
        cur = start_hz + step_hz / 2.0
        while cur - step_hz / 2.0 < stop_hz:
            centers.append(cur)
            cur += step_hz
    return centers


def measure_chunk_db(
    sdr: RtlSdr,
    center_hz: float,
    sample_rate_hz: float,
    fft_size: int,
    num_averages: int,
    usable_fraction: float = 0.80,
) -> Tuple[np.ndarray, np.ndarray]:
    """Tune, allow PLL settle + flush USB buffer, and return (freqs_hz, channel_db)."""
    sdr.center_freq = center_hz
    time.sleep(0.004)
    sdr.read_samples(8192)

    samples = sdr.read_samples(fft_size * num_averages)
    blocks = samples.reshape((num_averages, fft_size))
    blocks = blocks - np.mean(blocks, axis=1, keepdims=True)

    window = np.hanning(fft_size)
    window_norm = np.sum(window**2)

    spectra = np.fft.fftshift(np.fft.fft(blocks * window, axis=1), axes=1)
    psd_linear = np.mean(np.abs(spectra) ** 2, axis=0) / window_norm

    # Replace innermost DC bins with local median before smoothing.
    mid = fft_size // 2
    psd_linear[mid - 2 : mid + 3] = np.median(psd_linear)

    # 3-bin channel power average (~6 kHz @ 2.048 MSPS / 1024 FFT) suppresses 1-bin glitches.
    kernel = np.ones(3, dtype=np.float64) / 3.0
    chan_linear = np.convolve(psd_linear, kernel, mode="same")
    chan_db = 10.0 * np.log10(chan_linear + 1e-12)

    freqs = np.fft.fftshift(np.fft.fftfreq(fft_size, d=1.0 / sample_rate_hz)) + center_hz
    half_keep = int((fft_size * usable_fraction) / 2)
    sl = slice(mid - half_keep, mid + half_keep)
    return freqs[sl], chan_db[sl]


def capture_baseline(
    sdr: RtlSdr,
    centers: List[float],
    sample_rate_hz: float,
    fft_size: int,
    num_averages: int,
    baseline_sweeps: int = 3,
) -> Dict[float, np.ndarray]:
    """Measure multi-sweep max-hold background spectrum to ignore pulsing spurs."""
    baseline: Dict[float, np.ndarray] = {}
    for s in range(baseline_sweeps):
        for c in centers:
            _, pwr = measure_chunk_db(sdr, c, sample_rate_hz, fft_size, num_averages)
            if c not in baseline:
                baseline[c] = pwr
            else:
                baseline[c] = np.maximum(baseline[c], pwr)
        print(f"  Baseline pass {s + 1}/{baseline_sweeps} done.", flush=True)
    return baseline


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Find an analog walkie-talkie frequency across 27/49/VHF/UHF bands."
    )
    parser.add_argument("--start-mhz", type=float, default=None, help="Optional single-band start MHz")
    parser.add_argument("--stop-mhz", type=float, default=None, help="Optional single-band stop MHz")
    parser.add_argument("--rate-mhz", type=float, default=2.048, help="Sample rate in MHz (default: 2.048)")
    parser.add_argument("--gain", type=float, default=25.4, help="Manual RF gain in dB (default: 25.4)")
    parser.add_argument("--threshold", type=float, default=10.0, help="Trigger dB above max-hold baseline (default: 10.0)")
    parser.add_argument("--fft-size", type=int, default=1024, help="FFT size per block (default: 1024)")
    parser.add_argument("--averages", type=int, default=8, help="FFT blocks averaged per hop (default: 8)")
    parser.add_argument("--baseline-sweeps", type=int, default=3, help="Silent baseline sweeps (default: 3)")
    parser.add_argument("--max-sweeps", type=int, default=0, help="Stop after N sweeps (0 = run until duration/Ctrl+C)")
    parser.add_argument("--duration", type=float, default=0.0, help="Stop after S seconds (0 = unlimited)")
    parser.add_argument("--log", type=str, default=str(Path(__file__).parent.parent / "logs" / "walkie_hits.log"), help="Log file path")
    args = parser.parse_args()

    if args.start_mhz is not None and args.stop_mhz is not None:
        bands = [(args.start_mhz, args.stop_mhz)]
    else:
        bands = DEFAULT_BANDS_MHZ

    sample_rate_hz = args.rate_mhz * 1e6
    usable_step_hz = sample_rate_hz * 0.78
    centers = build_hop_centers(bands, usable_step_hz)
    log_path = Path(args.log)

    sdr = RtlSdr()
    best_overall_delta = -999.0
    best_overall_freq_hz = 0.0
    hit_counts: Dict[int, int] = {}

    try:
        sdr.sample_rate = sample_rate_hz
        sdr.gain = args.gain

        band_desc = ", ".join(f"{a:g}-{b:g} MHz" for a, b in bands)
        print(f"Scanning [{band_desc}] ({len(centers)} hops @ {args.rate_mhz:.3f} MSPS, gain {args.gain} dB).", flush=True)
        print("Step 1: Keep the walkie-talkie SILENT for baseline calibration...", flush=True)
        t_base = time.perf_counter()
        baseline = capture_baseline(
            sdr, centers, sample_rate_hz, args.fft_size, args.averages, args.baseline_sweeps
        )
        print(
            f"BASELINE_READY ({time.perf_counter() - t_base:.2f}s): "
            "Walkie-talkie can now transmit from the other room (Ctrl+C to stop).",
            flush=True,
        )
        log_path.parent.mkdir(parents=True, exist_ok=True)
        log_path.write_text(f"# Scan started {datetime.now().isoformat()}\n", encoding="utf-8")

        t_start = time.perf_counter()
        sweep_num = 0

        while True:
            if args.max_sweeps > 0 and sweep_num >= args.max_sweeps:
                break
            if args.duration > 0 and (time.perf_counter() - t_start) >= args.duration:
                break

            sweep_num += 1
            t0 = time.perf_counter()
            best_delta = -999.0
            best_freq_hz = 0.0
            hits: List[Tuple[float, float]] = []

            for c in centers:
                freqs, pwr = measure_chunk_db(sdr, c, sample_rate_hz, args.fft_size, args.averages)
                delta = pwr - baseline[c]
                idx = int(np.argmax(delta))
                peak_delta = float(delta[idx])
                if peak_delta >= args.threshold:
                    hits.append((float(freqs[idx]), peak_delta))
                if peak_delta > best_delta:
                    best_delta = peak_delta
                    best_freq_hz = float(freqs[idx])

            if best_delta >= args.threshold and best_delta > best_overall_delta:
                best_overall_delta = best_delta
                best_overall_freq_hz = best_freq_hz

            dt = time.perf_counter() - t0
            ts = datetime.now().strftime("%H:%M:%S")
            if hits:
                hits.sort(key=lambda x: x[1], reverse=True)
                bucket_hz = int(round(hits[0][0] / 12500.0) * 12500)
                hit_counts[bucket_hz] = hit_counts.get(bucket_hz, 0) + 1
                top_str = ", ".join(f"{f / 1e6:.4f} MHz (+{d:.1f} dB)" for f, d in hits[:3])
                line = (
                    f"[{ts} | Sweep {sweep_num} | {dt:.2f}s] SIGNAL -> {top_str} "
                    f"| Best: {best_overall_freq_hz / 1e6:.4f} MHz (+{best_overall_delta:.1f} dB)"
                )
                print(line, flush=True)
                with log_path.open("a", encoding="utf-8") as fp:
                    fp.write(line + "\n")
            else:
                best_note = (
                    f" | Best: {best_overall_freq_hz / 1e6:.4f} MHz (+{best_overall_delta:.1f} dB)"
                    if best_overall_freq_hz > 0
                    else ""
                )
                print(
                    f"[{ts} | Sweep {sweep_num} | {dt:.2f}s] Quiet "
                    f"(max +{best_delta:.1f} dB at {best_freq_hz / 1e6:.4f} MHz){best_note}",
                    flush=True,
                )
    except KeyboardInterrupt:
        print("\nStopped by user.")
    finally:
        sdr.close()
        if best_overall_freq_hz > 0:
            print(
                f"Strongest signal caught: {best_overall_freq_hz / 1e6:.4f} MHz "
                f"(+{best_overall_delta:.1f} dB above baseline)",
                flush=True,
            )
            if hit_counts:
                top_bucket = max(hit_counts.items(), key=lambda kv: kv[1])
                print(
                    f"Most frequent 12.5 kHz channel bin: {top_bucket[0] / 1e6:.4f} MHz ({top_bucket[1]} sweeps)",
                    flush=True,
                )


if __name__ == "__main__":
    main()
