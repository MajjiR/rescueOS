# How VoiceLink OS is built

Two programs: the **radio listener** (`edge/`, Python) hears the walkie-talkies. The **command centre**
(Next.js) understands, remembers and shows. They talk over HTTP, so they can run on different computers.

## The path of one radio message

```mermaid
sequenceDiagram
  participant R as Walkie-talkie
  participant L as Listener (edge/)
  participant C as Command centre
  participant S as Sarvam AI
  participant O as OpenAI
  participant D as Dashboard
  R->>L: Somebody talks
  L->>S: The recording
  S-->>L: The words
  L->>C: POST /api/radio/{code}
  C->>S: Translate to English, if needed
  C->>O: The words, the places, the open tasks
  O-->>C: What it is, how well it was heard, what it changes
  C->>C: Check each change, then make it
  D->>C: GET /api/ops/{code}, about once a second
```

1. **Hear.** The dongle takes in one window of the radio band. Each channel in it gets its own receiver,
   which starts recording when a signal rises above the noise (`edge/radio`, `edge/engine.py`).
2. **Write down.** The recording is transcribed as it was received. A cleaned copy is kept for people to
   listen to (`edge/stt.py`, `edge/audio`).
3. **Understand.** The AI gets the words with the names of the places, the open tasks and the teams. It
   answers with a kind (emergency, task, warning, update…), its confidence, the words it doubts, and what
   the message changes (`lib/mind.ts`).
4. **Check.** The AI only proposes. The engine checks each change against the operation as it is now, and
   makes it or leaves it (`lib/store.ts`).
5. **Show.** The dashboard reads the whole picture about once a second.

Phones follow the same path from step 3. A phone reads a report back first and sends it after a "yes".

## The rules

### Priority

| | When |
| --- | --- |
| **P1** | Critical: a life is in danger |
| **P2** | High |
| **P3** | Something is needed |
| **P4** | Everything else |

### When a message is not clear

Nothing is done. The message waits with the doubtful words marked, what they may have been, and what to
ask on the radio. It is settled when the officer corrects or dismisses it, or when the same channel says
it again clearly within five minutes.

### The same request again

- The AI recognises the same request in other words or another language. It stays one task, marked ×2, ×3.
- With the keyword rules, a report at the same place or within 150 metres is marked as a likely repeat.
  The officer joins them or keeps both. Nothing is deleted.

### Closing

- By voice: "the medical team has finished at the Food Court". If it is not certain which task was meant,
  the officer is asked.
- When the last team on it says it is done.
- With the **Resolve** button. A task can always be reopened.

### Silence

When a team has been sent and nobody has heard from it for a set time, an alert with a sound comes up. The
officer sets the time, from 15 seconds to an hour.

### Places

Gates and buildings inside the zone come from OpenStreetMap, with their names in other languages. A name
that is said but not on the map is added as *approximate* until somebody sets its position. An approximate
position is never given to a team as coordinates.

## Without the AI, or when it fails

| What | Then |
| --- | --- |
| Understanding | Keyword rules in three languages (`lib/extract.ts`) |
| Questions, next steps, report | Keyword answers and counted figures |
| Reading aloud | The browser's own voices |
| Speech to text on a phone | With no key, the browser's own recognition. If a call fails, the person says it again or types |
| Listener cannot reach the command centre | Messages wait and are sent later |

Simulations always use the keyword rules, so they play the same every time.

## Where the data is

- **With Postgres** (`lib/db.ts`): each operation is one document, changed inside a locked transaction, so
  several copies of the app see the same picture.
- **Without it:** in memory, cleared when the app restarts.
- The last 30 radio messages of each operation are kept with their audio.
- The listener keeps its own recordings in `edge/clips`, which Git ignores.

## The public demo

`/demo` shows the real dashboard and runs the real engine, but inside the visitor's browser.
`lib/demo/backend.ts` answers the dashboard's requests there, so nothing reaches the server. The story is
in `lib/demo/story.ts`; its messages and the AI's answers to them are written in advance.

On Vercel, `proxy.ts` leaves only the website and the demo open.

## Files to start with

| File | What it does |
| --- | --- |
| `lib/types.ts` | Every type |
| `lib/store.ts` | The engine: tasks, teams, zones, simulation |
| `lib/mind.ts`, `lib/openai.ts` | What the AI is asked, and how its answers are checked |
| `lib/radio.ts` | Radio messages, stage by stage |
| `lib/sarvam.ts` | Speech and translation |
| `lib/scenarios.ts`, `lib/templates.ts`, `lib/widgets.ts` | The templates |
| `lib/report.ts` | The figures in the report |
| `app/rescue/page.tsx` | The dashboard |
| `app/m/page.tsx` | The phone page |
| `edge/engine.py` | The listener |
