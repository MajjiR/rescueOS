# RescueOS Ear: radio to clean audio

Listens to walkie-talkies with an RTL-SDR dongle, saves each transmission as
its own clip and cleans it for speech-to-text.

```
walkie ))) dongle -> one receiver per channel -> squelch -> clip + JSON -> cleanup -> clean clip + JSON
                     radio/dsp.py                radio/recorder.py       audio/clean.py
```

## Set up

From the repository root (Python 3.11 or newer):

```
python -m venv .venv
.venv\Scripts\activate            (Linux and Mac: source .venv/bin/activate)
pip install -r edge/requirements-dev.txt
python -m pytest edge             no dongle needed
```

Only one program can use the dongle. Close SDR++ first.

## Use

1. Find the handset's frequency. Stay silent until it says BASELINE_READY, then transmit:
   `python -m edge.radio.scan`
2. Put it in [config/channels.yaml](config/channels.yaml), with a name for each channel.
3. Record: `python -m edge.radio.capture`
4. In a second terminal, clean the clips as they arrive: `python -m edge.pipeline`

To clean one existing recording: `python -m edge.pipeline --file clip.wav`

## What you get

`edge/clips/<date>/<frequency>_<name>/` holds, for each transmission:

| File | What it is |
| --- | --- |
| `13-42-58-120.wav` | As received, 16 kHz mono |
| `13-42-58-120.clean.wav` | Cleaned, for speech-to-text |
| `13-42-58-120.json` | Channel, time, length, signal strength, and `status` |

`status` is the hand-over between steps: `recorded`, then `cleaned` or
`rejected` (nobody spoke). Speech-to-text should pick up `cleaned` clips with
`waiting(root, "cleaned")` from `clips.py`.

Clips are people's voices. Git ignores them; keep it that way.

## If something is wrong

| You see | Try |
| --- | --- |
| "no dongle available" | Plug it in and close SDR++. On Windows the driver must be WinUSB (install it with Zadig). |
| "too slow: lost chunks" | Fewer channels, or channels closer together so a lower sample rate is enough |
| Empty clips | Raise `squelch_db` |
| Distant handsets missed | Raise `gain_db`, or lower `squelch_db` |
| The same voice on two channels | The handset is too close and overloads the dongle. Lower `gain_db` or move it away. |

## Limits

- Analog FM only. Digital (DMR) and encrypted radios are not decoded.
- All channels must fit in about 1.6 MHz. Further apart needs a second dongle.
- Noise reduction is spectral gating, not a neural model. Speech is found by
  loudness, so loud non-speech sounds can count as speech.
