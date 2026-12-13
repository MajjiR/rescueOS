# VoiceLink OS

[![CI](https://github.com/MajjiR/voicelink-os/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MajjiR/voicelink-os/actions/workflows/ci.yml)

**Plug in one dongle. Hear every radio.**

<p align="center">
  <img src="docs/screenshots/hardware.jpg" width="560" alt="A walkie-talkie held next to the radio dongle, which is connected to an antenna on a small tripod and to a USB cable">
</p>

<p align="center"><b>This is all the hardware:</b> a walkie-talkie, an antenna, and a USB radio dongle (the green board).<br>The dongle plugs into a laptop and hears the team's radios.</p>

VoiceLink OS listens to the walkie-talkies a team already carries, understands what people say, and
turns it into one live dashboard: what is needed, where, how urgent it is, and who is going.

It is made for any team that works by radio: events, hospitals, police, fire crews, air bases, oil rigs,
factories and disaster relief.

**[Website](https://voicelink-os.vercel.app)** · **[Try the guided demo](https://voicelink-os.vercel.app/demo)**, about two minutes, nothing to install

Built for the Scaler × Wispr Flow hackathon.

**And this is what it turns the talk into:**

![A medical operation on the dashboard](docs/screenshots/medical.jpg)

## How it works

```mermaid
flowchart LR
  A[Walkie-talkies] -->|radio| B[USB dongle]
  B --> C[Radio listener<br/>edge/]
  C -->|words and audio| D[Command centre<br/>Next.js]
  P[Phones] -->|speech| D
  D <-->|speech, translation| S[Sarvam AI]
  D <-->|understanding, plan, report| O[OpenAI]
  D --> E[Live dashboard]
  D <-->|MCP| F[Claude, ChatGPT]
```

1. **Hear.** One RTL-SDR dongle listens to several channels at once.
2. **Understand.** Each message becomes a task with a place, needs and urgency.
3. **Act.** The officer sends a team with one click, or by saying so.
4. **Close.** "The medical team has finished" closes the task, and a one-page report is ready.

## Start it

```bash
docker compose up --build
```

Or without Docker: `npm ci`, then `npm run dev`.

| Open | Address |
| --- | --- |
| Command centre | http://localhost:3000/rescue |
| Guided demo, about two minutes | http://localhost:3000/demo |
| Phone page | http://localhost:3000/m |

**No keys, dongle or microphone are needed to try it.** In the command centre, press **Play simulation** on
a template. The messages are scripted; sorting, grouping and sending teams is the real code.

To connect real radios and the AI, follow the **[installation guide](docs/INSTALL.md)**.

## What it does

### Turns a radio message into a task

"A student has fainted at the Food Court, send the medical team" becomes a critical task at the Food
Court, on the list and on the map.

![A message becomes a task](docs/screenshots/message-to-task.jpg)

### Does nothing when it is not sure

A bad line turned "send four stretchers to Food Court" into "700 4 stretches to foot cold". The doubtful
words are marked, the likely meaning is shown, and nothing happens until a person agrees.

![A misheard message waits for the officer](docs/screenshots/misheard.jpg)

### Shows who is going where

The same emergency reported twice, even in another language, stays one task marked ×2. If a team goes
silent, the officer gets an alert.

![A team on its way](docs/screenshots/dispatch.jpg)

### Writes the report

What was asked, who went, how long it took and what is still open, on one page to print.

![The one-page report](docs/screenshots/report.jpg)

### Comes ready for your work

Twelve templates, each with its own teams and places. Eleven have a scripted simulation to play.

![The templates](docs/screenshots/templates.jpg)

### Works on a phone

| Website | Guided demo | Phone as a walkie-talkie |
| --- | --- | --- |
| ![Website](docs/screenshots/phone-home.jpg) | ![Demo](docs/screenshots/phone-demo.jpg) | ![Join page](docs/screenshots/phone-join.jpg) |

### Preview: acts outside the dashboard

Calling a duty officer, updating a Google Sheet or a Notion page. **This screen is a preview:** nothing is
called, sent or connected yet.

![The Actions preview](docs/screenshots/actions.jpg)

## What it uses

| Part | With a key | Without |
| --- | --- | --- |
| Understanding, commands, plan, report | OpenAI | Keyword rules and counted figures |
| Speech, spoken replies, translation | Sarvam AI, in Telugu, Hindi and English | The browser's own speech, no translation |
| Map and place names | OpenStreetMap | The same; no key needed |
| Saved data | Postgres | Memory, cleared when the app restarts |

## The code

| Folder | What is in it |
| --- | --- |
| `app/rescue`, `components` | The command centre |
| `app/demo`, `components/demo`, `lib/demo` | The public demo. It runs the same dashboard inside the visitor's browser, with no server |
| `app/m` | The phone page |
| `app/api` | The API |
| `lib` | The engine: understanding, tasks, teams, report |
| `edge` | The radio listener, in Python |
| `packages/sdk` | TypeScript client |
| `services/audio` | Optional audio cleaner |

```bash
npm test          # the engine
npx tsc --noEmit  # types
npm run build     # production build
```

GitHub Actions runs these on every pull request, with the radio tests and a start from Docker.

## Good to know

- **It has no login on the operation routes.** Run it on a network you trust. See
  [Run it for real](docs/INSTALL.md#5-run-it-for-real).
- It hears every radio in range on its channels, including people outside your zone.
- Recognising a handset is a good guess, not proof of who is speaking.
- The events in the simulations are made up, and their figures say "Sample data".
- This is a prototype. Do not rely on it alone in an emergency.

## Documentation

- **[Installation guide](docs/INSTALL.md)**: command centre, AI keys, dongle, phones, server
- **[API guide](docs/API.md)** and **[OpenAPI file](docs/openapi.yaml)**: every route
- **[How it is built](docs/ARCHITECTURE.md)**: the path of a message and the rules
- **[Radio listener](edge/README.md)**: settings, Python library, problems and fixes
