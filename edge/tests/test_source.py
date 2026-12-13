"""RtlSource with a stand-in for the dongle process."""

import sys

import numpy as np
import pytest

from edge.radio.source import RtlSource, SourceError


def pretend(monkeypatch, code):
    monkeypatch.setattr(RtlSource, "COMMAND", [sys.executable, "-c", "import os, sys, time\n" + code])


def test_samples_arrive_and_it_stops_at_once(monkeypatch):
    pretend(monkeypatch, "size = int(sys.argv[4])\nwhile True: sys.stdout.buffer.write(bytes([255, 0]) * size); time.sleep(0.01)")
    for _ in range(3):  # as when the band is changed
        source = RtlSource(256_000, 446e6, 10)
        iq = next(iter(source))
        assert len(iq) == source.size and np.allclose(iq, 1 - 1j)
        source.close()
        assert source._process.returncode is not None


def test_the_reason_for_a_failed_start_is_passed_on(monkeypatch):
    pretend(monkeypatch, "sys.exit('Found a tuner\\nERROR no dongle available')")
    with pytest.raises(SourceError, match="^no dongle available$"):
        RtlSource(256_000, 446e6, 10)


def test_unplugging_is_noticed(monkeypatch):
    pretend(monkeypatch, "sys.stdout.buffer.write(bytes(2 * int(sys.argv[4])))")
    source = RtlSource(256_000, 446e6, 10)
    with pytest.raises(SourceError, match="unplugged"):
        list(source)
    source.close()
