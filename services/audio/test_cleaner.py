"""Checks the cleaner on synthetic radio-like audio: a speech-like tone burst in
hiss, with hum and a click at the end. Run: python test_cleaner.py"""
import io

import numpy as np
import soundfile as sf

from cleaner import TARGET_SR, clean, snr_db

rng = np.random.default_rng(1)
sr = 8000
t = np.arange(int(sr * 4)) / sr
voice = np.zeros_like(t)
a, b = int(sr * 1.0), int(sr * 3.0)
tt = t[a:b]
voice[a:b] = 0.25 * np.sin(2 * np.pi * 440 * tt) * (0.6 + 0.4 * np.sin(2 * np.pi * 4 * tt)) + 0.1 * np.sin(2 * np.pi * 1200 * tt)
hiss = 0.04 * rng.standard_normal(len(t))
hum = 0.05 * np.sin(2 * np.pi * 50 * t)
click = np.zeros_like(t)
click[int(sr * 3.5):int(sr * 3.52)] = 0.02 * rng.standard_normal(int(sr * 0.02))
x = (voice + hiss + hum + click).astype(np.float32)

buf = io.BytesIO()
sf.write(buf, x, sr, format="WAV")
out, rep = clean(buf.getvalue())
y, osr = sf.read(io.BytesIO(out))

print(rep.as_dict())
assert osr == TARGET_SR, "output must be 16 kHz"
assert y.ndim == 1, "output must be mono"
assert rep.speech_found, "speech burst should be found"
assert rep.duration_out_s < rep.duration_in_s, "silence should be trimmed"
assert 1.8 < rep.duration_out_s < 2.8, f"expected about 2 s of speech plus margin, got {rep.duration_out_s}"
assert rep.snr_out_db > rep.snr_in_db, "SNR should improve"
assert rep.peak_out_dbfs < 0, "must not clip"

silence = io.BytesIO()
sf.write(silence, 0.0005 * rng.standard_normal(sr * 2).astype(np.float32), sr, format="WAV")
_, rep2 = clean(silence.getvalue())
assert not rep2.speech_found, "pure noise must not be reported as speech"
print("ok")
