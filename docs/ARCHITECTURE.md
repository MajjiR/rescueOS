# RescueOS architecture

This document describes the code as it is in this repository. File names, function
names and numbers are taken from the source. Where the code and `README.md`
differ, the code is described here and the difference is listed at the end.

## What the system is

RescueOS is one Next.js application that coordinates a disaster rescue by voice.
It has three kinds of user. The **officer** sits at the command centre
(`app/page.tsx`, served at `/`), starts a rescue operation, sees every report as
an incident on a map and in a priority queue, and dispatches units. **Responders
and volunteers** open the phone page (`app/m/page.tsx`, served at `/m`), join the
operation with a 4-character code or by being inside its zone, and report by
speaking in Telugu, Hindi or English; the phone reads back what it understood and
sends it after a "yes". **Residents who need help** use the same phone page in a
simpler mode with three one-tap buttons and a hold-to-speak button, and see which
unit has been sent to them. All state is held in the memory of the server process
(`lib/store.ts`); there is no database and no login.

## How a spoken report travels

The steps below follow one report from a responder's phone, in **Hold** mode, to a
pin on the officer's map. Steps marked "with a key" happen when the server has
`SARVAM_API_KEY` set; "without a key" is the fallback.

### 0. The phone learns which path to use

When the phone page loads, `useVoiceStatus()` in `lib/client.ts` calls
`GET /api/voice`. The route (`app/api/voice/route.ts`) returns
`{ sarvam: sarvamOn() }`, where `sarvamOn()` in `lib/sarvam.ts` is true when
`SARVAM_API_KEY` is a non-empty string. The hook passes the answer to
`setSarvam()` in `lib/speech.ts`, which switches the speech path for the page.
If the request fails, the page assumes there is no key. The phone page shows
which mode is active in a line under the header.

### 1. Microphone to text

Pressing the talk button (`TalkButton` in `app/m/page.tsx`) calls
`talk.holdStart()`, which calls `listen(lang, { hold: true, ... })` in
`lib/speech.ts`. Releasing the button calls `stop()`.

- **With a key:** `listen()` calls `recordForSarvam()`. It opens the microphone
  with `getUserMedia`, records with `MediaRecorder` (`audio/webm;codecs=opus`,
  `audio/webm` or `audio/mp4`, whichever the browser supports) and stops after at
  most 28 seconds. A recording smaller than 1,500 bytes is treated as a tap and
  dropped. Otherwise the audio is posted as a form to `POST /api/voice/stt`. The
  route (`app/api/voice/stt/route.ts`) calls `speechToText()` in `lib/sarvam.ts`,
  which sends the file to Sarvam's `/speech-to-text` with model `saaras:v4`, the
  language code (`en-IN`, `hi-IN` or `te-IN`) and up to 50 scenario place names as
  `keyterms`. The route returns `{ text, language }`.
- **Without a key:** `listen()` calls `listenBuiltIn()`, which uses the browser's
  `SpeechRecognition` (or `webkitSpeechRecognition`) with the same locale. It runs
  one short recognition at a time and restarts it while the button is held, then
  joins the parts.

Either way `onDone(text)` fires once and the text reaches `handle(text)` inside
the `VoiceFlow` component. The text box at the bottom of the screen calls the
same `handle()`, so typed sentences follow the rest of this path unchanged.

### 2. Text to fields

`handle()` calls `understandText(text)` in `lib/client.ts`, which posts
`{ text }` to `POST /api/voice/understand`. The route has Sarvam translate it when
it is not in Latin letters, then calls `understand()` in `lib/mind.ts`.

- `understand()` always runs the keyword rules first: `extract(text)` and
  `intentOf(text)` from `lib/extract.ts`.
- **With an OpenAI key** it asks `gpt-6.2-sol` for an answer in a fixed JSON
  shape (`lib/openai.ts`). The model gets the words, the translation, the places,
  the open items, the teams and the last messages. It answers with how well the
  message was heard, its tag, and what it changes: new requests, progress,
  finished items and teams on the move. The result has `source: 'openai'`.
- The answer is a proposal. `applyChanges()` in `lib/store.ts` checks each change
  against the operation as it is now. An item closes only when the place was
  really said or the same channel was involved; otherwise the officer is asked.
- A radio message with several doubtful words is not acted on. It waits in the
  stage `unclear`, with the doubtful words marked, what they may have been and
  what to ask back, until the officer confirms it or it is said again clearly.
- **Without a key**, or if the call fails or times out, the rules' result is
  returned with `source: 'rules'`.
- If the phone cannot reach the server at all (or gets no answer in 14 seconds),
  `understandText()` runs `extract()` and `isReport()` on the phone itself.

The result is `{ fields, isReport, source }`. `fields` is the `Fields` type
described under "State model".

### 3. Report or talk

On a responder's or volunteer's phone, `intercept()` in `ResponderView` looks at
`isReport`. If the sentence is not a report, it is either a reply to a dispatch
(`ackFromSpeech()` finds "received", "on the way", "reached" or "done" and the
phone sends an `ack` action) or plain talk (sent as a `say` action with
`kind: 'talk'`). Neither is read back. A report continues to step 4.

A resident's phone has no `intercept()`. Everything a resident says is treated
as a report. If nothing specific was understood, `prepare()` in `VictimView`
adds the need `rescue` and raises a `low` urgency to `high`.

### 4. Read-back, yes or no, correction

`VoiceFlow` sets the phase to `review` and speaks `readback(fields, lang, hasGps)`
from `lib/phrases.ts` through `speak()` in `lib/speech.ts`.

- **With a key:** `speak()` posts `{ text, lang }` to `POST /api/voice/tts`.
  `textToSpeech()` in `lib/sarvam.ts` calls Sarvam's `/text-to-speech` with model
  `bulbul:v3`, codec `mp3` and pace 1.1, and the phone plays the returned audio.
  Sentences are cached on the server (up to 300) and on the phone.
- **Without a key**, or if the request or playback fails: `speakBuiltIn()` uses
  the browser's `speechSynthesis`. If the phone has no voice for the chosen
  language it speaks the English version of the sentence.

When the read-back ends the phone listens for one utterance without a button
press (`talk.autoListen()`). The answer goes back into `handle()`:

- `yesNo(text)` returns `yes` → `submit()`.
- Otherwise `correction(text, target)` builds a patch for only the fields the
  speaker mentioned. "no, eight people" gives `{ people: 8 }` and leaves the
  place and needs alone. The phone speaks `changed()` ("Changed. People: ...")
  and asks again.
- A bare "no" makes the phone ask which field is wrong (`SAY.whichWrong`);
  naming a field (`detectField()`) or tapping one makes the next utterance the
  new value of that field.

Yes/no detection and corrections always use the keyword rules in
`lib/extract.ts`, on the phone, whether or not a key is set. The **Yes, send**
and **No** buttons do the same thing as the spoken words.

### 5. Phone to server

`submit()` calls `send('report', transcript, fields, corrections)` in the
`Joined` component. It builds a `SayInput` with a new `clientId`, the speaker's
name, role and unit, the language, and the phone's GPS position (or `null`),
writes it to the outbox in `localStorage` (`rescueos.outbox2`) and calls
`flushOutbox()`, which posts `{ type: 'say', ...SayInput }` to
`POST /api/ops/[code]`.

### 6. Server: report, incident, duplicate flag, priority

The route (`app/api/ops/[code]/route.ts`) calls `say(op, input)` in
`lib/store.ts`. `say()` ignores a `clientId` it has already stored, then calls
`addReport()`, which:

1. Places the report: the phone's GPS, else the coordinates of the named
   scenario place, else the position of the speaker's unit, else the scenario
   centre.
2. Looks for an open, unflagged incident with the same place name
   (case-insensitive) or within 150 metres. If one exists, the new incident's
   `dupOf` is set to it.
3. Creates one `Report` and one new `Incident`, runs `combine()` to compute the
   incident's fields and `priorityOf()` to set its priority, and posts a
   `Message` of kind `report` to the channel.

The route replies with `{ ok, snap }`, where `snap` is the output of
`snapshot()`. After building the snapshot the route calls `translateMissing()`.
**With a key** this asks Sarvam's `/translate` (model `mayura:v1`) for an English
line for each report or talk message whose language is not English and whose
text contains non-Latin characters. It runs in the background, so the English
line appears on a later poll. **Without a key** it does nothing.

### 7. Server to the officer's map

The `Operation` component in `app/page.tsx` calls `useOp(code, 1200)`, which
fetches `GET /api/ops/[code]` every 1.2 seconds. `IncidentCard` shows the
incident in the queue, and `OpMap` (`components/OpMap.tsx`) draws a marker
labelled `P1` to `P4` at `incident.loc` on OpenStreetMap tiles through Leaflet.
An incident that is flagged as a likely duplicate is not drawn as its own pin; it
is listed inside the card of the incident it may duplicate, with **Merge** and
**Keep separate** buttons.

Phones poll too: `useOp(code, 1500, beat)` posts a `presence` action every 1.5
seconds with the phone's name, role, unit and position, and gets the snapshot
back.

### Other ways a report is made

- **Live mode** (`LiveMode` in `app/m/page.tsx`) keeps listening. It always uses
  the browser's built-in recognition, even with a key, because `listen()` only
  takes the Sarvam path when no `onSegment` callback is given. Each phrase is
  classified with `isReport()` and `extract()` on the phone (keyword rules, not
  Sarvam). A report is sent after `LIVE_DELAY` = 4 seconds unless cancelled;
  there is no read-back. Other talk is shown as ignored and not sent.
- **Manual mode** (`ManualForm`) sends the tapped fields directly, with a
  transcript that starts with `[manual]`.
- **Resident buttons** (`sos()` in `VictimView`) send a report at once:
  Trapped (`rescue`, urgency `high`), Medical (`medical`, `critical`),
  Food / water (`food` and `water`, `medium`). The transcript starts with
  `[SOS button]`.
- **Simulation** (see "Rules").

## State model

All types are in `lib/types.ts`. The stored operation (`Op`) is a private type
in `lib/store.ts`; clients only ever see a `Snapshot`.

**Operation** (`Op` in `lib/store.ts`): `code`, `name`, `scenario`, `zone`,
`createdAt`, `reports`, `incidents`, `dispatches`, `units`, `messages`,
`members` (a map keyed by name), `seen` (client ids already stored), `seq`
(counter for ids) and `sim`. The code is 4 characters from
`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. Operations live in a `Map` on `globalThis`.

**Zone** (`Zone`): `center` (`{ lat, lng }`), `radius` in metres, and an
optional `polygon` (array of `{ lat, lng }`). A circle has no `polygon`. For a
polygon, `center` is the average of its points and `radius` is the distance to
the farthest point (at least 200 m); these are used for map zoom and the radar.

**Fields** (`Fields`): `landmark` (string or null), `people`, `families`,
`critical` (numbers or null), `needs` (array of `Need`), `qty` (stated quantity
per need), `blocked` (array of place names), `urgency` (`critical`, `high`,
`medium` or `low`). The 14 needs are `rescue`, `medical`, `ambulance`,
`stretcher`, `wheelchair`, `medicine`, `oxygen`, `food`, `water`, `boat`,
`shelter`, `blankets`, `fire`, `airlift`.

**Report** (`Report`): `id`, `clientId`, `at`, `from`, `role`, `transcript`,
`english` (optional translation), `corrections` (what was said to correct it),
`lang`, `fields`, `gps` (where the phone was, or null), `loc` (where it is
placed on the map), `incidentId`, `simulated`.

**Incident** (`Incident`): `id`, `reportIds`, `fields` (combined from its
reports), `priority` (1 to 4), `loc`, `dupOf`, `status` (`open` or `resolved`),
`createdAt`.

**Duplicate flag:** there is no separate object. It is the incident's `dupOf`
field: the id of the incident this one probably repeats, or null.

**Unit** (`Unit`): `id`, `name`, `kind` (`team`, `boat`, `ambulance`, `airlift`,
`fire`, `supply`), `base`, `pos`, `status` (`idle` or an `AckStatus`).

**Dispatch** (`Dispatch`): `id`, `unitId`, `incidentId`, `instruction`, `status`
(`dispatched`, `received`, `on the way`, `reached`, `done`), `createdAt`,
`updatedAt`.

**Message** (`Message`): `id`, `at`, `from`, `role`, `unitId`, `text`, `lang`,
`kind` (`report`, `talk`, `ack`, `dispatch`), `english` (optional), `reportId`,
`loc`, `simulated`. The server keeps the last 300 messages per operation.

**Member** (`Member`): `name`, `role` (`responder`, `volunteer`, `victim`,
`officer`, `system`), `unitId`, `pos`, `lastSeen`.

**Snapshot** (`Snapshot`), what every client receives: `code`, `zone`,
`hasScript`, `name`, `scenarioId`, `center`, `zoom`, `createdAt`, `reports`,
`incidents` (sorted by priority, then age), `dispatches`, `units`, `messages`
(the last 80), `members`, `places` (each `blocked`, `reported` or `unchecked`),
`counters`, `totals` (per need: summed quantity and number of places), `sim`
(`running`, `done`, `speed`, `step`, `steps`, or null) and `phoneUrls`.

## Rules

### Priority P1 to P4

`priorityOf(fields)` in `lib/extract.ts`:

| Priority | Condition |
| --- | --- |
| P1 | `urgency` is `critical` |
| P2 | `urgency` is `high` |
| P3 | any other urgency, with at least one need |
| P4 | no needs |

Urgency from the keyword rules (`analyse()` in `lib/extract.ts`): `critical` if a
count of critical people was stated or a word from the `CRITICAL` list is present
(for example unconscious, bleeding, buried, smoke); otherwise `high` if a word
from the `HIGH` list is present (for example trapped, elderly, child, pregnant,
fire, stretcher); otherwise `medium` if there is any need; otherwise `low`.
With a Sarvam key the model proposes the urgency, but `understand()` never lets
it be lower than the rules' value.

An incident's fields are recomputed from its reports by `combine()` in
`lib/store.ts` every time reports are added: the largest `people`, `families`,
`critical` and per-need quantity (largest, not the sum, because duplicates
repeat the same request), the union of needs and blocked places, the first
landmark found, and the highest urgency. The priority follows from that.

### Duplicates

Detected in `addReport()` in `lib/store.ts`. A new report is flagged as a likely
duplicate of an existing incident when that incident is open, is not itself
flagged, and either has the same landmark (compared in lower case) or is less
than **150 metres** away. Distance is computed by `metres()` using 110,540 m per
degree of latitude and 111,320 m × cos(latitude) per degree of longitude.

Nothing is merged automatically. The flagged incident keeps its own report and
is left out of the queue, the map pins, the counters and the totals until the
officer decides:

- **Merge** (`merge()`): the flagged incident's reports and dispatches move to
  the parent, the flagged incident is removed, and the parent is recombined. No
  report is deleted.
- **Keep separate** (`keepSeparate()`): `dupOf` is cleared and the incident
  joins the queue as its own entry.

Blocked routes are the exception: the `blocked` counter and the blocked place
markers use every open incident, flagged or not.

### When an incident resolves

- Automatically, in `ack()`: when a unit reports `done` and no other dispatch
  for the same incident is still unfinished, `resolve()` sets the incident's
  status to `resolved`.
- By hand: the **Resolve** button sends a `resolve` action.

A unit can hold one unfinished dispatch at a time; `dispatch()` refuses a unit
that has one, and refuses an incident that is not open. Several units can be
sent to one incident.

### When a phone counts as inside a zone

`inZone(pos, zone)` in `lib/store.ts`:

- Circle: the distance from the phone to `zone.center` is less than or equal to
  `zone.radius`.
- Polygon: ray casting over the polygon's points.

The join screen posts the phone's position to `POST /api/near`; `nearby()`
returns every operation whose zone contains it, nearest centre first, and the
phone offers those and pre-fills the first code. The position is sent in the
request body, not the URL. A phone outside every zone joins by typing the code.
Being inside a zone only affects this offer; a phone with the code can join from
anywhere.

Zone limits: a circle's radius is clamped to 200 to 50,000 metres
(`clampRadius()`); the default is 2,500 m, or 800 m for the fire scenario. A
polygon needs 3 to 80 points (`zoneFromPolygon()`).

### How the simulation is played

Each scenario in `lib/scenarios.ts` has a `script`: a list of events with a time
`t` in seconds. An event is something said (`say`), a dispatch, or a unit status
(`ack`). The five scripts run to between 70 and 99 seconds at 1× speed.

- `createOp()` with `simulate: true` creates the operation with a `sim` clock.
  A live operation that has a script can start it later with a `sim` action.
- There is no timer on the server. `tick()` runs whenever `snapshot()` is
  called, that is, whenever any client polls. It adds the real time since the
  last tick multiplied by `speed` to the clock and plays every event whose `t`
  has been reached.
- `play()` handles a spoken line the same way as a real one from that point on:
  it runs `isReport()` and `extract()` (the keyword rules, never Sarvam) and
  calls the same `addReport()`. The speaker is placed at the named scenario
  place with a small fixed offset. Dispatch and ack events call the same
  `dispatch()` and `ack()` functions the officer and the phones use.
- Simulated reports and messages have `simulated: true`, and the command centre
  labels them.
- Speed is clamped to 0.5 to 8 by `setSim()`; the command centre offers 1×, 2×
  and 4×. `restart` clears reports, incidents, dispatches, messages and members
  and starts again from zero.
- An operation created from a zone the officer drew has no script and cannot
  play a simulation.

## API reference

All routes are under `app/api/`. Bodies and responses are JSON unless stated.
No route checks who is calling.

### `GET /api/ops`

Lists operations, newest first.

Response: `OpSummary[]` — `{ code, name, scenarioId, createdAt, incidents, reports, simulated, zone }`.
`incidents` counts incidents that are not flagged as duplicates.

### `POST /api/ops`

Starts an operation.

Request body:

```
{
  scenarioId: 'cyclone' | 'flood' | 'earthquake' | 'fire' | 'pandemic',
  simulate?: boolean,
  zone?: { name: string, center?: { lat, lng }, radius?: number, polygon?: { lat, lng }[] }
}
```

With `zone`, the operation is centred on the drawn zone, has no scenario places
and no script, and gets the scenario's units moved around the new centre. If
`zone.polygon` is an array it is used; otherwise `center` and `radius` are.

Responses: `200 { code }`; `400 { error: 'unknown scenario' }`;
`400 { error: 'a polygon needs at least 3 points' }` when the polygon is not
usable.

### `GET /api/ops/[code]`

The live picture of one operation. The code is not case-sensitive.

Responses: `200 Snapshot`; `404 { error: 'No rescue operation with this code' }`.

### `POST /api/ops/[code]`

Everything that changes an operation. The body is one action with a `type`.

Responses: `200 { ok: true, snap }`; `400 { ok: false, snap }` when the action
is unknown or refused; `404` as above.

| `type` | Other fields | What it does | Refused when |
| --- | --- | --- | --- |
| `say` | `clientId`, `from`, `role`, `unitId`, `text`, `lang`, `gps`, `kind` (`report` or `talk`), `fields?`, `corrections?` | Stores a report (when `kind` is `report` and `fields` is present) or a talk message. A repeated `clientId` is ignored and still answers `ok: true`. | `clientId` or `from` is missing, or `text` is not a string |
| `presence` | `name`, `role`, `unitId`, `pos` | Records that this member is connected and where. Used as the phone's poll. | never (ignored without a name) |
| `merge` | `incidentId` | Merges a flagged incident into the one it duplicates | the incident is not flagged or its parent is gone |
| `separate` | `incidentId` | Clears the duplicate flag | no such incident |
| `resolve` | `incidentId` | Marks the incident resolved | no such incident |
| `dispatch` | `incidentId`, `unitId` | Creates a dispatch with an English instruction and posts it to the channel | incident or unit missing, incident not open, or the unit has an unfinished dispatch |
| `ack` | `unitId`, `status` (`received`, `on the way`, `reached`, `done`), `by` | Updates the unit's unfinished dispatch; `done` may resolve the incident | status not in the list, or the unit has no unfinished dispatch |
| `broadcast` | `text`, `lang` (`en`, `hi`, `te`; default `en`) | Posts a talk message from Command | empty text |
| `sim` | `running?`, `speed?`, `restart?` | Starts, pauses, resumes, speeds up or restarts the simulation | the operation has no script (unless `restart` is set) |
| `zone` | `center`, `radius`, `polygon?` | Replaces the zone with a polygon if given, otherwise a circle | unusable polygon, or a centre that is not two finite numbers |

### `POST /api/near`

Request body: `{ lat: number, lng: number }`.

Responses: `200 OpSummary[]` — operations whose zone contains the position,
nearest first; `400 []` when `lat` or `lng` is not a finite number.

### `GET /api/voice`

Response: `{ sarvam: boolean }`.

### `POST /api/voice/stt`

Request: multipart form with `file` (the audio) and `lang` (`en`, `hi` or `te`;
anything else lets Sarvam detect the language).

Responses: `200 { text, language }`; `501 { error: 'SARVAM_API_KEY is not set' }`;
`400 { error: 'no audio' }`; `413 { error: 'audio too long' }` above 8,000,000
bytes; `502 { error: 'speech-to-text failed' }`.

### `POST /api/voice/tts`

Request body: `{ text: string, lang?: 'en' | 'hi' | 'te' }` (default `en`).

Responses: `200` with `content-type: audio/mpeg` (mp3 bytes);
`501 { error: 'SARVAM_API_KEY is not set' }`; `400 { error: 'no text' }`;
`502 { error: 'text-to-speech failed' }`. Text is cut at 2,400 characters.

### `POST /api/voice/understand`

Request body: `{ text: string }`.

Responses: `200 { fields: Fields, isReport: boolean, source: 'sarvam' | 'rules' }`;
`400 { error: 'no text' }`. This route answers with the keyword rules when there
is no key or the Sarvam call fails.

## Fallbacks and limits

### No Sarvam key

- Speech to text: the browser's built-in recognition. If the browser has none,
  the phone page says so and the text box still works.
- Read-back and dispatches: the browser's built-in voices, in English when the
  phone has no Telugu or Hindi voice.
- Understanding: the keyword rules in `lib/extract.ts`.
- English line for the officer: none; the original text is shown alone.
- Both pages state which mode is active.

### A Sarvam or OpenAI call fails

Sarvam calls time out after 15 seconds by default and 25 seconds for speech to text
(`call()` in `lib/sarvam.ts`). OpenAI gets 20 seconds for a message and up to 60 for
the report (`lib/mind.ts`).

| Call | What happens |
| --- | --- |
| Understanding (`gpt-6.2-sol`) | `understand()` catches the error and returns the keyword rules' result for that sentence. |
| Commands, plan, report (`gpt-6.3-astra`) | Questions are answered by keyword and nothing is changed; the briefing is counted; the report uses plain sentences. |
| Text to speech (`bulbul:v3`) | The route answers 502; `speak()` falls back to the built-in voice for that sentence. |
| Speech to text (`saaras:v4`) | The route answers 502; `recordForSarvam()` reports `speech service unavailable` and delivers empty text. That utterance is lost; the speaker has to repeat it or type it. It is **not** retried through the built-in recognition. |
| Translation (`mayura:v1`) | A warning is logged and the message keeps no English line. Each message is tried once. |

### The network drops on the phone

- A report or talk message is written to `localStorage` before it is sent
  (`writeOutbox()` in `app/m/page.tsx`). `flushOutbox()` retries every 4 seconds
  while anything is waiting and when the browser fires `online`. An item stays
  in the outbox on a network error or a 5xx answer and is removed on any other
  answer. Because the server stores each `clientId` once, a retry cannot create a
  second copy.
- An item is also removed when the server answers 4xx. If the server restarted
  and the operation no longer exists (404), the queued item is dropped.
- Understanding falls back to the keyword rules on the phone.
- The phone shows "No connection" and the count of saved items, and speaks
  "Saved on this phone".
- Replies to a dispatch (`sendAck()`) are **not** queued; a reply made while
  offline is lost.
- With a key, speech to text needs the server, so speaking does not work while
  offline; the text box, Manual mode and the resident buttons do. Without a key
  it depends on whether the browser's own recognition works offline, which this
  code does not control.
- The phone page must have been loaded before the network dropped. Nothing in
  the repository caches the page for offline loading.

### The server restarts

With `DATABASE_HOST` or `DATABASE_URL` set, operations are kept in Postgres
(`lib/db.ts`) and survive a restart. The rest of this section is about running
without a database.

All operations are in a `Map` on `globalThis` in `lib/store.ts`. A restart
clears every operation, report and message. The command centre then shows
"No rescue operation with code ... The server may have restarted", and phones
show that the operation is no longer running.

### Other limits visible in the code

- No authentication: anyone who can reach the server can read `GET /api/ops`
  and post actions to any operation whose code they know.
- Members are keyed by name, so two phones that join with the same name are one
  member.
- A snapshot carries only the last 80 messages; the server keeps 300.
- Reports with no GPS, no known place name and no unit are all placed at the
  scenario centre, so they flag each other as duplicates.
- If the officer resolves an incident (or its last unit reports done) while
  another incident is still flagged as its duplicate, the flagged incident stays
  out of the queue and off the map: the queue and the map both skip incidents
  with `dupOf` set, and duplicates are only listed inside the card of an open
  parent. The reports remain in the channel.
- Map tiles come from `tile.openstreetmap.org`. If they cannot load, the markers
  are still drawn on a plain background.
- The limits listed in `README.md` under "Limits of this prototype" also apply.

## Module map

| File | Responsibility |
| --- | --- |
| `lib/types.ts` | Shared types: fields, report, incident, unit, dispatch, message, member, zone, snapshot, the `say` input. |
| `lib/extract.ts` | Keyword rules for three languages: `extract`, `isReport`, `yesNo`, `detectField`, `correction`, `ackFromSpeech`, `priorityOf`. No browser or server APIs. |
| `lib/scenarios.ts` | The five scenarios: places with aliases, units, timed scripts. Exports `PLACES` for the rules. |
| `lib/phrases.ts` | Everything spoken or shown on the phone in three languages: labels, `readback`, `changed`, `dispatchText`. |
| `lib/speech.ts` | Browser speech in and out: `listen` and `speak`, each with a Sarvam path and a built-in path. |
| `lib/sarvam.ts` | Server-side calls to Sarvam AI: `speechToText`, `textToSpeech`, `toEnglish`, `translateMissing`, `understand`. Holds the key. |
| `lib/client.ts` | Browser helpers: `useOp` (polling), `postOp`, `useVoiceStatus`, `understandText`. |
| `lib/store.ts` | In-memory state and all rules that change it: operations, zones, reports, incidents, duplicates, dispatch, acks, presence, simulation, `snapshot`. |
| `app/api/ops/route.ts` | List and create operations. |
| `app/api/ops/[code]/route.ts` | Read one operation; apply an action to it. |
| `app/api/near/route.ts` | Operations whose zone contains a position. |
| `app/api/voice/route.ts` | Whether a Sarvam key is set. |
| `app/api/voice/stt/route.ts` | Audio to text. |
| `app/api/voice/tts/route.ts` | Text to audio. |
| `app/api/voice/understand/route.ts` | Text to fields. |
| `app/page.tsx` | Command centre: start screen, zone drawing, incident queue, radar, units, channel. |
| `app/m/page.tsx` | Phone page: join, hold / live / manual / feed modes, read-back loop, outbox, resident view. |
| `components/OpMap.tsx` | Leaflet map of one operation. |
| `components/ZonePicker.tsx` | Leaflet map for drawing a new zone. |
| `scripts/test-extract.ts` | `npm test`: runs every scenario line and a set of cases through the rules. |
| `Dockerfile`, `docker-compose.yml` | Build and run the standalone Next.js server on port 3000; pass `SARVAM_API_KEY` through when set. |
| `.env.example` | The one optional setting, `SARVAM_API_KEY`. |

## Where the code differs from README.md

- `README.md` says that if a Sarvam call fails or times out, "that one request
  uses the fallback". This holds for understanding and text to speech. For
  speech to text it does not: `lib/speech.ts` (`recordForSarvam`, the `catch`
  after the `/api/voice/stt` request) returns empty text and an error instead of
  trying the built-in recognition.
- `README.md` lists "Understanding a message" as OpenAI `gpt-6.2-sol` when a key
  is set. Live mode and the simulation use the keyword rules regardless
  (`heard()` in `app/m/page.tsx`, `play()` in `lib/store.ts`), and corrections
  and yes/no always use the rules.
- `README.md` says "GPS is attached to every report". The position is attached
  when the phone has one; otherwise `gps` is `null` (`send()` in
  `app/m/page.tsx`, `Report.gps` in `lib/types.ts`) and the report is placed by
  place name, unit position or the scenario centre.
- `README.md` says reports "sync when the network returns". Reports and talk
  do; replies to a dispatch are not queued (`sendAck()` in `app/m/page.tsx`).
