# VoiceLink OS API

Everything the dashboard does goes through these routes, so your own program can do it too.

- **Address:** `http://localhost:3000`, or wherever you run it.
- **OpenAPI file:** [openapi.yaml](openapi.yaml) describes every route and type. Open it in
  [Swagger Editor](https://editor.swagger.io), or import it into Postman.
- **Format:** JSON in and out, except audio. Times are milliseconds since 1970.
- **Errors:** `{ "error": "what went wrong" }` with a 4xx or 5xx status.

> **There is no login on the operation, radio and voice routes.** Anyone who can reach the server can use
> them. Keep it on a network you trust or put your own login in front. Only `/api/mcp` needs a key.
>
> On Vercel these routes answer 404 unless `VOICELINK_DEMO=0` is set.

## Quick start

Start a simulation, look at it, and send a team.

```bash
# 1. Start one. The answer is its code, for example {"code":"K7QM"}
curl -X POST http://localhost:3000/api/ops \
  -H "content-type: application/json" \
  -d '{"scenarioId":"medical","simulate":true}'

# 2. The live picture: tasks in "incidents", teams in "units"
curl http://localhost:3000/api/ops/K7QM

# 3. Send team U1 to task I4 (use ids from step 2)
curl -X POST http://localhost:3000/api/ops/K7QM \
  -H "content-type: application/json" \
  -d '{"type":"dispatch","incidentId":"I4","unitId":"U1"}'
```

## All routes

| Route | What it does |
| --- | --- |
| **Operations** | |
| `GET /api/ops` | List operations |
| `POST /api/ops` | Start an operation |
| `GET /api/ops/{code}` | The live picture |
| `POST /api/ops/{code}` | Change it: one action per request |
| `POST /api/ops/{code}/ai` | Ask or tell the AI something |
| `GET /api/ops/{code}/report` | The one-page report |
| `GET /api/ops/{code}/excel` | Tasks with times and evaluation, events and messages, as an Excel file |
| `POST /api/ops/{code}/telegram` | `{"on": true}` switches alerts on; `{"send": "test"}` or `{"send": "sheet"}` sends to the followers |
| `POST /api/near` | Operations whose zone covers a position |
| `POST /api/place` `{text}` | Places on OpenStreetMap for a typed sentence, with the type of operation and size it named. Creates nothing |
| `GET /api/templates` | Templates people made |
| `POST /api/templates` | `{text}` suggests a template for a kind of work, `{save}` keeps one, `{remove}` deletes one by id |
| **Radio** | |
| `GET /api/radio/{code}` | The last 30 radio messages and who is talking |
| `POST /api/radio/{code}` | Send a recording |
| `PUT /api/radio/{code}` | Say which channels are heard now |
| `GET /api/radio/{code}/{id}` | The audio. `?variant=clean` for the cleaned one |
| `POST /api/radio/{code}/{id}` | Correct or dismiss an unclear message |
| **Voice** | |
| `GET /api/voice` | Which AI services have a key |
| `POST /api/voice/stt` | Speech to text |
| `POST /api/voice/tts` | Text to speech |
| `POST /api/voice/understand` | What a sentence means, without changing anything |
| `POST /api/voice/speak` | The website's voices |
| **Agents and calls** | |
| `POST /api/mcp` | MCP server for Claude, ChatGPT and others |
| `GET`, `POST /api/fo` | Whether calls are set up; place one approved call |
| **Sign-in** | |
| `POST /api/auth/otp`, `/verify`, `/logout` | Email code sign-in for the console |
| `POST /api/oauth/register`, `/approve`, `/token` | OAuth for agents |
| `GET /.well-known/oauth-protected-resource`, `/oauth-authorization-server` | OAuth addresses |
| `POST /api/checkout` | Payment page. The website does not use it now |

## Operations

### Start one: `POST /api/ops`

| Field | |
| --- | --- |
| `scenarioId` | `crowd`, `medical`, `police`, `fire`, `aviation`, `oilrig`, `industry`, `cyclone`, `flood`, `earthquake`, `pandemic` or `mining` |
| `simulate` | `true` plays the scripted messages. `mining` has none |
| `zone` | Your own area: `name` with `center` and `radius` in metres, or with `polygon` (3 points or more) |

```json
{ "scenarioId": "crowd", "zone": { "name": "College campus", "center": { "lat": 12.8387, "lng": 77.6649 }, "radius": 300 } }
```

### Change one: `POST /api/ops/{code}`

Send one action. The answer is `{ "ok": true, "snap": … }` with the new picture. A refused action
answers 400 with `"ok": false`, and nothing changes.

| `type` | Other fields | What it does |
| --- | --- | --- |
| `say` | `clientId`, `from`, `role`, `unitId`, `text`, `lang`, `gps`, `kind`, `fields` | Adds a message. `kind: "report"` with `fields` opens a task; `kind: "talk"` can update or close one. The same `clientId` twice counts once |
| `dispatch` | `incidentId`, `unitId` | Sends a team. Refused if it is already on a job |
| `ack` | `unitId`, `status`, `by` | The team says `received`, `on the way`, `reached` or `done` |
| `resolve`, `reopen` | `incidentId` | Closes or reopens a task |
| `notOver` | `incidentId` | "It is not over yet", when it may have been reported finished |
| `heardFrom` | `incidentId` | The team answered another way; the silence timer starts again |
| `merge`, `separate` | `incidentId` | Joins a likely repeat to the first report, or keeps both |
| `clearAll` | | Removes every task, message and recording. A simulation pauses |
| `undoClear` | | Brings back what the last `clearAll` removed |
| `quietAfter` | `seconds` (15 to 3600) | How long a team may be silent before an alert |
| `broadcast` | `text`, `lang` | A message to everybody |
| `place`, `removePlace` | `name`, `at` | Puts a place on the map, or removes it |
| `findPlaces` | | Looks up gates and buildings on OpenStreetMap |
| `zone` | `center`, `radius`, `polygon` | Moves or redraws the area |
| `pin` | `on` | Keeps the operation at the top of the list |
| `sim` | `running`, `speed`, `restart` | Controls a simulation |
| `presence` | `name`, `role`, `unitId`, `pos` | A phone says it is there |

### Tell the AI: `POST /api/ops/{code}/ai`

```json
{ "text": "Send a free team to the most urgent one" }
```

```json
{ "reply": "Sending Ambulance 1.", "done": ["Ambulance 1 sent: Send 4 stretchers, Food Court"], "failed": [] }
```

It does what it is told straight away, so only send the officer's own words. `reply` is `null` without
an OpenAI key.

## Radio

The listener in [edge/](../edge/README.md) uses these. You can send recordings from anything else.

```bash
curl -X POST http://localhost:3000/api/radio/K7QM \
  -F "file=@message.wav;type=audio/wav" -F "source=Gate A"
```

The answer comes at once with status 202. Then `stage` in `GET /api/radio/{code}` moves on:

`cleaning` → `transcribing` → `understanding` → `done`

| It can also stop at | Meaning | What to do |
| --- | --- | --- |
| `unclear` | Probably misheard. Nothing was done | `POST /api/radio/{code}/{id}` with the right `text`, or `"ignore": true` |
| `awaiting-text` | Could not be transcribed | Send the `text` the same way |
| `failed` | See `error` | |

Already have the words? Add `text` and your own `id` to the form, and transcribing is skipped. Sending
the same `id` again is safe. Audio may be up to 16 MB.

The listener has its own small API on port 8730. [edge/server.py](../edge/server.py) lists it, and
[edge/client.py](../edge/client.py) wraps it for Python.

## Voice

`POST /api/voice/understand` is the quickest way to see what the AI makes of a sentence:

```bash
curl -X POST http://localhost:3000/api/voice/understand \
  -H "content-type: application/json" \
  -d '{"text":"Gate B, two people fainted, need a stretcher"}'
```

```json
{
  "fields": { "landmark": "Gate B", "people": 2, "needs": ["stretcher"], "qty": { "stretcher": 1 }, "urgency": "critical", "task": "Send a stretcher for two people" },
  "isReport": true,
  "intent": "report",
  "source": "openai",
  "reading": { "tag": "task", "topic": "medical", "confidence": "high", "doubtful": [] }
}
```

Shortened here. To file it, send the `fields` back in a `say` action with `kind: "report"`.

`stt` and `tts` answer 501 when there is no Sarvam key. `lang` is `en`, `hi` or `te`.

## Agents (MCP)

Claude, ChatGPT and other agents can connect to `/api/mcp`. Sign in at `/console` to get your key; this
needs email sign-in to be set up (`SES_FROM`). Agents that support OAuth can sign in by themselves.

| Tool | What it does |
| --- | --- |
| `list_apps` | The apps |
| `list_operations` | Live operations and their codes |
| `get_incidents` | Open tasks of one operation, most urgent first |
| `file_report` | Files a report for the officer |

An agent can read and file reports. It cannot send a team.

From TypeScript, use the client in [packages/sdk](../packages/sdk/README.md).
