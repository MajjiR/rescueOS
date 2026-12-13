"""Streams the dongle to stdout as raw bytes. RtlSource runs this as a separate process.

On Windows the RTL-SDR driver can hang or crash when a stream is stopped, and a stream has
to be stopped to change the band. Here that is done by ending the process, so the driver
cannot take the listener down with it.

    python dongle.py <samples per second> <centre Hz> <gain dB> <samples per chunk>
"""

import os
import sys


def main() -> None:
    out = os.dup(1)
    os.dup2(2, 1)  # whatever the driver prints must not end up among the samples
    if sys.platform == "win32":
        import msvcrt

        msvcrt.setmode(out, os.O_BINARY)
    rate, centre, gain, size = int(sys.argv[1]), float(sys.argv[2]), float(sys.argv[3]), int(sys.argv[4])
    try:
        from rtlsdr import RtlSdr
    except ImportError as exc:
        sys.exit(f"ERROR the RTL-SDR driver is not installed ({exc}); run: pip install -r edge/requirements.txt")
    try:
        sdr = RtlSdr()
    except Exception as exc:
        sys.exit(f"ERROR no dongle available ({exc}). Is it plugged in, and is SDR++ or another radio app closed?")
    try:
        sdr.sample_rate, sdr.center_freq, sdr.gain = rate, centre, gain
        for _ in range(3):
            sdr.read_bytes(size * 2)  # the first reads after tuning are not settled

        def send(data, _) -> None:
            view = memoryview(bytes(data))
            try:
                while view:
                    view = view[os.write(out, view):]
            except OSError:
                os._exit(0)  # the listener has gone

        sdr.read_bytes_async(send, size * 2)  # no gaps between reads, unlike separate reads
    except Exception as exc:
        print(f"ERROR the dongle stopped ({exc})", file=sys.stderr, flush=True)
    os._exit(1)  # skips the driver's own clean-up, which can hang


if __name__ == "__main__":
    main()
