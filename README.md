# VoiceLink OS

[![CI](https://github.com/MajjiR/voicelink-os/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MajjiR/voicelink-os/actions/workflows/ci.yml)

**Group intelligence for every team on a radio.**

VoiceLink OS listens to walkie-talkies and phones in one zone and turns what
people say into one live dashboard. Rescue (RescueOS) is one kind of operation
on it; events, medical, mining and police work the same way.

Responders and trapped residents speak in Telugu, Hindi or English. Each thing
they say reaches the command centre with their position, already sorted into
people, needs and blocked routes. The officer sees one live picture and
dispatches from it.

Built for the Scaler × Wispr Flow hackathon.

## Note for judges

- **One command, no keys:** `docker compose up --build`, then open http://localhost:3000. No `.env` file is needed.
- **No API key? You will see a notice** saying the app is in fallback mode. Everything still works: press **Play simulation** on any scenario to watch a full rescue operation, and the phone page uses your browser's own microphone.
- **With keys** in `.env`, speech and translation run on Sarvam AI (`SARVAM_API_KEY`), and understanding, commands, the dashboard plan and the report run on OpenAI (`OPENAI_API_KEY`). See *What it depends on*.
- **Phone page:** http://localhost:3000/m. Join with the 4-letter code shown on an operation. Every phone screen also has a text box, so no microphone is needed to try it.
- **Pitch deck:** [docs/RescueOS_pitch_deck.pdf](docs/RescueOS_pitch_deck.pdf)

## Zones, actions and places

Each zone drawn in the command centre is one session with its own code. Radios and phones connected to that code feed one list of actions.

- **Requests and warnings** open an action, at the place that was named: "I need a medical team at Gate A".
- **Progress** is added to it: "the medical team is on the way to Gate A".
- **Closing** works by voice: "Gate A is resolved". "Not resolved yet" keeps it open. If several things are open at Gate A, the officer is asked which one was meant. Anything can be reopened.
- **Places** are read from the map (OpenStreetMap) as soon as a zone is drawn or moved, with their names in other languages, and given to the AI. When somebody names one, the map goes there and rings it. Other names are added as people say them, marked *approximate* until an officer sets the position; an approximate position is never given to a team as coordinates.

The listener hears every radio in range on the channels it is set to. It cannot tell whether a speaker is inside the zone.

## Screenshots

**Command centre** — incident queue by priority, questions box, radar of who is active, live map.

![Command centre](docs/screenshots/command-centre.jpg)

| Rescuer app | Volunteer app | Resident: "I need help" |
| --- | --- | --- |
| ![Rescuer](docs/screenshots/phone-rescuer.jpg) | ![Volunteer](docs/screenshots/phone-volunteer.jpg) | ![Resident](docs/screenshots/phone-resident.jpg) |
| Hears the dispatch, replies by voice | Live feed of everything said | One tap for help, sees which team is coming |

## The apps

| App | Address | Who uses it |
| --- | --- | --- |
| Command centre | `/` | The officer: starts an operation, sees the live picture, dispatches |
| Rescuer app | `/m` | Rescue teams: report by voice, hear dispatches, reply |
| Volunteer app | `/m` (role: Volunteer) | Volunteers: report and follow the live feed |
| Resident help page | `/m?role=victim` | People in danger: one tap or one sentence |

## Radio listener

[edge/](edge/README.md) listens to walkie-talkies with an RTL-SDR dongle and transcribes
them live. Connect it to an operation and the Radio tab shows who is talking now; each
message is filed for the officer to review.

1. Start the app, open an operation and note its join code.
2. Run `python -m edge`, open Radio setup, enter the app's address and the code, press Connect.

Other programs can use the listener through its Python SDK.

## Simulations

Five scripted scenarios run with no team and no microphone: cyclone, flash flood, earthquake, building fire, pandemic. The voices are scripted and labelled as a simulation; the extraction, duplicate grouping, priority and dispatch are the same code real phones use. Use 2× or 4× to speed one up.

## Start it

```bash
docker compose up --build
```

Then open:

- **Command centre:** http://localhost:3000
- **Phone page:** http://localhost:3000/m

No keys and no `.env` file are needed. A Sarvam AI key is optional (see
*What it depends on*).

Without Docker: `npm install`, then `npm run dev`.

## Try it in two minutes

1. On the command centre, pick a scenario and press **Play simulation**.
   A scripted rescue operation plays out: reports arrive, duplicates are
   grouped, units are dispatched and report back. Speed it up with 2× or 4×.
2. Note the 4-character **join code** at the top right.
3. Open the phone page in another tab, enter the code, and join as a
   **Responder**, a **Volunteer**, or as **I need help**.
   To draw your own area instead, use **Create a rescue zone**.
4. No microphone? Every phone screen has a text box that takes the same
   sentences. Try: `Singh Nagar, six people trapped, one is critical, need two stretchers and 20 litres of water`

The simulated voices are scripted and labelled as such. Everything after the
words — extraction, grouping, priority, dispatch — is the same code real
phones use.

### On a real phone

Browsers only allow the microphone and GPS on HTTPS:

```bash
npm run dev:https
```

Open the phone address shown at the top of an operation and accept the
certificate warning. Use Chrome on Android or Safari on iPhone.

## What it does

**Rescue operation and code.** The officer starts an operation and gets a
code. Everyone who joins with it shares one channel. Everything said is kept.

**Rescue zones.** The officer draws a zone on the map for any place — a
circle (centre and radius) or a polygon (click each corner) — or starts from
a scenario. A phone whose GPS is inside an active
zone is offered that rescue and joins with one tap; everyone else uses the
code. The zone can be resized, moved or redrawn as a polygon while the
operation runs.

**Three kinds of people.** Responders, volunteers and residents who need
help each join from the same phone page.

**Phone, for responders**
- Three ways to report: **Hold** to speak, **Live** hands-free listening, or
  **Manual** tapping.
- The app pulls out place, people, families, critical cases, needs with
  quantities ("10 litres of water", "two stretchers"), blocked routes and
  urgency, reads it back, and sends only after a spoken or tapped *yes*.
- On *no*, only the wrong part changes: say "no, eight people", or tap a field.
- Live mode sends a heard report after a 4-second cancel window and ignores
  other talk.
- Plain talk goes to the channel and is spoken on the other phones.
- Dispatches are spoken; reply "received", "on the way", "reached", "done".
- The phone's GPS position is attached to a report whenever the phone has one;
  otherwise the report is placed by its place name. Reports and messages save
  on the phone and sync when the network returns (replies to a dispatch are
  not queued).

**Phone, for residents who need help**
- One-tap buttons for trapped, medical, food and water.
- Or say where you are and what you need.
- Shows which unit has been sent and its status.

**Command centre**
- Incident queue sorted P1 to P4, every original report kept.
- Likely duplicates (same place name, or within 150 m) grouped; the officer
  confirms each merge.
- Counters, and totals of what is still needed across all incidents.
- Radar: how many rescuers, volunteers and residents are active, plotted
  inside the zone with the open requests.
- Live map: incidents, units, people, blocked routes, unchecked areas, the
  zone. Hover a pin to see what was asked for there and who said it.
- Dispatch a team, boat, ambulance, helicopter, fire engine or supply vehicle;
  the best match for the needs is suggested first.
- An incident closes when its last unit reports done.
- Message every phone from Command, by typing or by voice.

**Scenarios:** cyclone landfall, flash flood, earthquake, building fire,
pandemic containment. Each can be played as a simulation or started empty for
real phones.

## What it depends on

The app starts and works with no keys. Sarvam AI handles languages: speech, voice
and translation. OpenAI decides what the words mean and what to do about them.
Either key can be left out, and that part falls back.

| Part | With its key | Without the key (fallback) |
| --- | --- | --- |
| Speech to text | Sarvam `saaras:v4`: the phone records, the server transcribes | The phone browser's built-in recognition |
| Spoken read-back and dispatches | Sarvam `bulbul:v3` voice in Telugu, Hindi or English | The phone's built-in voices (English if it has no Telugu or Hindi voice) |
| Understanding a message | OpenAI `gpt-6.2-sol`: what it changes, its tag (emergency, task, warning, radio check…), and which words were probably misheard | Keyword rules for three languages |
| Officer's questions and commands, next steps, report | OpenAI `gpt-6.3-astra` | Keyword answers, counted briefing, plain report |
| English line for the officer | Sarvam `mayura:v1` translates Telugu and Hindi reports | Original text only |
| Live hands-free mode | Built-in recognition (needs a continuous stream) | Built-in recognition |
| Map | OpenStreetMap tiles, no key | Same |

To switch them on, copy `.env.example` to `.env` and add the keys. They
stay on the server; phones never see it. If understanding or the spoken
reply fails or times out, that one request uses the fallback. If
speech-to-text fails, the phone says so and the person speaks again or types.
Corrections ("no, eight people"), yes/no answers and the scripted simulation
always use the keyword rules. If the map tiles cannot load, markers
still show.

## How it is built

One Next.js app holds the backend, the command centre and the phone page.

| Path | What it is |
| --- | --- |
| `lib/extract.ts` | Rule-based extraction. Pure TypeScript, reusable from React Native. |
| `lib/scenarios.ts`, `lib/templates.ts` | The templates: places, units, scripted radio stories. |
| `lib/widgets.ts` | Sample widgets of each template, shown only in a simulation. |
| `lib/phrases.ts` | Everything the app says, in three languages. |
| `lib/speech.ts` | Speech in and out on the phone: Sarvam path and built-in path. |
| `lib/sarvam.ts`, `app/api/voice` | Server side of Sarvam AI: speech-to-text, text-to-speech, translation. |
| `lib/mind.ts`, `lib/openai.ts` | What the AI is asked and how its answers are checked: messages, commands, the dashboard plan, the report. |
| `lib/tags.ts` | Message tags, and the radio words of aviation, oil rigs, industry, mines, disaster relief, fire, police, events and medicine. |
| `lib/db.ts` | Postgres, when `DATABASE_HOST` or `DATABASE_URL` is set. |
| `lib/store.ts` | State, in Postgres or in memory: operations, reports, incidents, units, channel, simulation. |
| `app/api/ops`, `app/api/near` | `GET/POST /api/ops`, `GET/POST /api/ops/[code]`, `POST /api/near` (rescues covering a position). |
| `app/page.tsx`, `components/OpMap.tsx`, `components/ZonePicker.tsx` | Command centre. |
| `app/m/page.tsx` | Phone page. |

`npm test` runs every scenario line through the extraction rules.

### Checks

Every push and pull request to `main` runs two jobs in GitHub Actions
(`.github/workflows/ci.yml`). The first installs from the lockfile,
type-checks, runs `npm test` and makes a production build. The second builds
the Docker image, starts it with `docker compose up` with no keys and no
`.env` file, and checks that the command centre and the phone page answer on
port 3000.

## Limits of this prototype

- Speech has been exercised through the text box and by feeding Sarvam's own
  generated audio back into its recogniser; real microphone input in Telugu
  and Hindi needs testing on phones.
- The walkie-talkie relays speech as text that other phones read aloud. It
  does not carry the speaker's own voice.
- Without a database, state is in memory and clears when the server restarts. Hosts that run several copies of the app, such as Vercel, need the database: set the `DATABASE_` variables in `.env.example`.
- With a database, zones and the last 30 recordings of each are kept until somebody deletes them.
- Place names in the scenarios are real localities; coordinates are
  approximate and the events are invented.
- The phone page must already be open to work without a network.
- No React Native app yet; the phone page stands in for it.

## More documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how a spoken report travels through the code, the state model, the rules, the API reference and the fallbacks.
- [docs/DEMO.md](docs/DEMO.md): a script for the 3-minute demo video, with setup and recording checklists.
- [docs/PITCH.md](docs/PITCH.md): text for the pitch deck, with placeholders for the figures the team still has to add.
