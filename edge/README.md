# RescueOS Ear: walkie-talkies to words

Listens to many walkie-talkie channels at once with one RTL-SDR dongle, records
each transmission, cleans it and transcribes it. Use the dashboard, or build on
it from Python.

```
dongle -> one receiver per channel -> squelch -> clip -> cleanup -> speech-to-text -> dashboard
          radio/dsp.py                radio/recorder.py  audio/clean.py  stt.py       server.py, web/
                                      engine.py runs all of it
```

## Set up

From the repository root (Python 3.11 or newer):

```
python -m venv .venv
.venv\Scripts\activate            (Linux and Mac: source .venv/bin/activate)
pip install -e edge               add [local] for speech-to-text without internet: "edge[local]"
```

Cloud transcription uses `SARVAM_API_KEY`, from the environment or the `.env`
file in the repository root. Only one program can use the dongle: close SDR++ first.

## Dashboard

```
python -m edge            opens http://127.0.0.1:8730
python -m edge --demo     no dongle: simulated handsets replay your own recorded clips
```

- **Waterfall.** Every signal in the band. Click one to add it as a channel.
- **Band.** Choose a walkie-talkie preset, or set the centre, width and gain.
- **Live and Radio setup.** Live is for following the conversation. Radio setup has the band,
  presets and capacity.
- **Channels.** Rename them ("Medical", "Gate A"); names are kept. Click one to see only its
  messages. A channel turns green while somebody talks, and shows which handset.
- **What is being said.** Words appear while somebody is talking (cloud only) and
  are replaced by the full transcript when they stop. Each entry shows its signal
  strength, cleaning time and which engine transcribed it.
- **Capacity.** How many channels would fit in the band, and an estimate of how
  many this computer could process.

There is no login. The dashboard is only reachable from this computer unless
started with `--host 0.0.0.0`, which lets anyone on the network hear the recordings.

## Python

```python
from edge import RadioEngine, load_settings

engine = RadioEngine(load_settings())

@engine.on("clip")
def heard(clip):
    if clip["status"] == "transcribed":
        print(clip["channelName"], clip.get("radioName"), clip["text"])

engine.run()
```

[engine.py](engine.py) lists the events. [server.py](server.py) lists the HTTP
API, for programs in other languages. `python -m edge.radio.capture` does the same
in a terminal, and `python -m edge.radio.scan` finds an unknown handset's frequency.

## Settings

[config/channels.yaml](config/channels.yaml) is where a first start gets its
settings. Changes made in the dashboard are kept in `edge/clips/settings.json`;
delete that file to go back, or pass `--config`.

**`vocabulary` is empty by default, and should never hold emergency words.** A listed word can be written down
when nobody said it: with "stretcher" listed, a real recording of "mic testing
1 2 3" came back as "stretcher testing 1 2 3". List names only. Each clip is also
transcribed without the list, and any word that then disappears is marked "Not
certain this was said".

## Telling handsets apart

Every handset transmits slightly off frequency, by an amount that is its own.
Together with its CTCSS tone, that is used to recognise it on any channel. It is a
good guess, not proof of who is speaking:

- two handsets can be too alike to separate (a `?` after the name marks a close call)
- the offset moves with temperature, so one handset can be listed twice; give both
  entries the same name to join them
- transmissions shorter than about a third of a second are too short to tell

## Files

`edge/clips/<date>/<frequency>_<name>/` holds, for each transmission:

| File | What it is |
| --- | --- |
| `13-42-58-120.wav` | As received, 16 kHz mono. This is what gets transcribed. |
| `13-42-58-120.clean.wav` | Cleaned, for people to listen to |
| `13-42-58-120.json` | Channel, handset, time, signal, text and `status` |

`status` goes from `recorded` to `cleaned` to `transcribed`, or to `rejected`
(nobody spoke). If transcription fails the clip stays `cleaned` and can be tried
again from the dashboard.

Clips are people's voices. Git ignores them; keep it that way. With cloud
transcription they are also sent to Sarvam.

## If something is wrong

| You see | Try |
| --- | --- |
| "No dongle" | Plug it in and close SDR++. On Windows the driver must be WinUSB (install it with Zadig). It retries by itself. |
| A channel stays silent | Transmit and look for the handset on the waterfall. Factory channel lists differ between batches. |
| Empty clips | Raise `squelch_db` |
| Distant handsets missed | Raise the gain, or lower `squelch_db` |
| "Echo of a louder channel" | The handset is too close and overloads the dongle. The copy is not recorded. Lower the gain or move it away. |

## Limits

- Analog FM only. Digital (DMR) and encrypted radios are not decoded.
- One dongle hears about 1.6 MHz at once. Channels further apart need a second one.
- Two people talking on the same channel at once cannot be separated.
- Noise reduction is spectral gating, not a neural model. Speech is found by
  loudness, so loud non-speech sounds can count as speech.

## Tests

```
pip install -r edge/requirements-dev.txt
python -m pytest edge             no dongle needed
```
