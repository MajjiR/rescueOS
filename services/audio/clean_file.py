"""Clean one recording from the command line.

    python clean_file.py in.wav out.wav

Useful on the Raspberry Pi to check a radio recording before it is sent.
"""
import sys

from cleaner import clean

if len(sys.argv) != 3:
    sys.exit(__doc__)
with open(sys.argv[1], "rb") as f:
    wav, report = clean(f.read())
with open(sys.argv[2], "wb") as f:
    f.write(wav)
for k, v in report.as_dict().items():
    print(f"{k:>18}: {v}")
