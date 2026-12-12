# Technical spec

## 1. Repository layout (target)

```
rescueOS/
├── app/, components/, lib/        existing Next.js console (command centre + /m phone page)
│   └── app/api/radio/ingest, app/api/mesh/ingest, app/bench   ← new
├── packs/                          domain packs (rescue, oil-rig, mining, construction, events, police)
├── edge/                           Python: runs on the Pi (or laptop)
│   ├── config/channels.yaml
│   ├── radio/  airband.conf, watcher.py, channelizer.py (fallback)
│   ├── audio/  clean.py (band-pass, CTCSS notch, squelch-tail trim, RNNoise/DeepFilterNet, VAD)
│   ├── stt/    server.py (FastAPI local STT: faster-whisper, whisper.cpp, IndicConformer), router.py
│   ├── ai/     translate.py, understand.py (cloud → local → rules)
│   ├── mesh/   gateway.py (serial ↔ console)
│   └── pipeline.py  (clip → clean → STT → translate → understand → POST ingest)
├── firmware/link-node/             PlatformIO, RadioLib + NimBLE
├── packages/                       SDK (npm workspaces)
│   ├── core/  mesh/  edge-client/
├── hardware/                       WireViz YAML, BOM CSV, enclosure STL (later)
├── bench/                          datasets manifest, runners, results/*.json
└── docs/plan/                      this plan
```

## 2. Radio capture

**RTLSDR-Airband multichannel config** (`edge/radio/airband.conf`), sketch:

```
devices: ({
  type = "rtlsdr"; index = 0; gain = 25; centerfreq = 446.1; correction = 0;
  mode = "multichannel"; sample_rate = 2.4;
  channels: (
    { freq = 446.00625; modulation = "nfm"; squelch_snr_threshold = 8.0;
      outputs: ({ type = "file"; directory = "/var/rescueos/clips/ch1"; filename_template = "ch1";
                  split_on_transmission = true; include_freq = true; }); },
    # … one block per channel, ch2 … ch16
  );
});
```

- 12.5 kHz NFM channels. One dongle covers ~2 MHz of usable bandwidth, so a whole PMR band or a cluster of commercial channels is heard at once. Different bands (VHF + UHF) need a second dongle.
- Fallback channelizer (`channelizer.py`): `pyrtlsdr` 2.4 MS/s → per-channel frequency shift → low-pass + decimate to 16 kHz → FM discriminator → de-emphasis → energy/SNR squelch → write WAV.
- Clip metadata: `{channel, freq, startedAt, durationMs, rssi}` in a sidecar JSON.

## 3. Audio cleanup (`edge/audio/clean.py`)

Order matters:
1. Resample to 16 kHz mono float.
2. Trim the squelch tail: find the final noise burst (sudden broadband energy in the last 300 ms) and cut it.
3. Butterworth high-pass 300 Hz (order 4): removes CTCSS sub-tones (67–254 Hz) and hum. Low-pass 3.4 kHz.
4. Denoise: `rnnoise` (48 kHz internally; resample in/out) by default; `deepfilternet` when `QUALITY=high`; `noisereduce` (stationary spectral gating, noise profile from the first 200 ms) as a pure-Python fallback.
5. Normalise to −20 LUFS with a peak limiter at −1 dBFS.
6. Silero VAD: drop clips with < 300 ms of speech; trim leading/trailing silence.
Output: `clip.clean.wav` + metrics (`snr_before`, `snr_after`, `speech_ms`, `ms`).

## 4. AI tiers

Every stage has the same contract and the same fallback order. The engine used is always returned and shown on screen.

| Stage | Cloud (internet) | Local (LAN laptop or Pi) | Floor |
| --- | --- | --- | --- |
| STT | Sarvam `saaras` (Indic + English, auto language ID) | faster-whisper `small`/`medium` int8 (en, hi + language ID); IndicConformer (kn, te, ta, ml…); whisper.cpp on the Pi | Mark "untranscribed", keep the audio, retry later |
| Translate | Sarvam `mayura` / translate | IndicTrans2 distilled 200M | Show the original only |
| Understand | Sarvam-105b or Claude, JSON + validator | Ollama `qwen3:4b` / `gemma3:4b` (laptop), `qwen3:1.7b` (Pi), `format: json` | `lib/extract.ts` rules + domain-pack keywords |

**Routing logic** (`edge/ai/router.py`):
```
online = last cloud call succeeded within 30 s, or a health ping to the cloud succeeds (2 s timeout)
for tier in ([cloud] if online else []) + [local, floor]:
    try with timeout (cloud STT 8 s, local STT 15 s, LLM 10 s) → validate → return {result, engine, ms}
```
Circuit breaker: 3 cloud failures in a row → skip cloud for 60 s.

**Language set for the demo:** Kannada (kn), Telugu (te), Hindi (hi), Tamil (ta), English (en); also Malayalam, Marathi, Bengali through cloud. `Lang` in `lib/types.ts` is widened from `'en'|'hi'|'te'` to include `kn`, `ta`, `ml`, `mr`, `bn`.

**Understanding schema** (generalised from `Fields`):
```ts
type Intel = {
  kind: 'task' | 'incident' | 'status' | 'request' | 'ack' | 'chatter';
  priority: 'P1' | 'P2' | 'P3' | 'P4';
  summary: string;               // one English line
  location: string | null;
  people: number | null;
  hazards: string[];             // from the pack's hazard list
  equipment: string[];
  needs: { item: string; qty?: number }[];
  assignee: string | null;       // team / unit / call sign
  ackOf: string | null;          // the task this acknowledges
  escalate: boolean;
};
```
The validator drops values outside the pack's lists, and the priority can never be lower than the rules' priority (the existing safety property in `lib/sarvam.ts`).

## 5. LoRa mesh protocol (RescueOS Link)

**Radio settings (default profile "LongFast-IN"):** 865.0625 MHz (keep within 865–867 MHz), BW 125 kHz, SF9, CR 4/5, preamble 16, sync word 0x12, TX 14 dBm (raise to 20–22 dBm for range tests). Airtime for a 64-byte packet at SF9/125 kHz ≈ 0.3 s; at SF12 ≈ 1.8 s. Profiles: `ShortFast` SF7 (≈0.1 s, short range), `LongSlow` SF11.

**Packet (little-endian), 16-byte header + payload ≤ 200 bytes:**

| Offset | Size | Field |
| --- | --- | --- |
| 0 | 1 | version (1) |
| 1 | 1 | type: 1 TEXT, 2 REPORT, 3 POSITION, 4 ACK, 5 HELLO, 6 TELEMETRY, 7 SOS |
| 2 | 4 | msgId (random u32) |
| 6 | 4 | src node id (low 32 bits of the MAC) |
| 10 | 4 | dst node id (0xFFFFFFFF = broadcast) |
| 14 | 1 | hopLimit (start at 3) high nibble · hopsTaken low nibble |
| 15 | 1 | flags: bit0 wantAck, bit1 encrypted, bit2 fromGateway |
| 16 | n | payload: UTF-8 for TEXT; CBOR for REPORT/POSITION/TELEMETRY |

**REPORT CBOR example** (≈60–90 bytes): `{t:"report", l:"kn", tx:"<original text>", p:"P1", loc:[12.97,77.59], n:6, nd:["medical","water"]}`.

**Managed flood:**
```
on receive(pkt):
  if pkt.msgId in seen (LRU 64): if pending rebroadcast of it → cancel; return
  seen.add(pkt.msgId)
  if pkt.dst in (me, BROADCAST): deliver to BLE/serial; if wantAck and dst==me: send ACK(msgId)
  if hopLimit > 0 and pkt.dst != me:
      delay = random(50..150) ms + clamp(snr+10, 0..20) * 15 ms   # weak link (far node) relays first
      schedule rebroadcast(pkt with hopLimit-1, hopsTaken+1) after CAD says the channel is clear
on send(wantAck): retry at 2 s, 4 s, 8 s until ACK or 3 tries → report status to the phone
```
**HELLO** every 60 s ± jitter: node id, battery, firmware version → neighbour table (RSSI, SNR, last seen), shown on the dashboard as a mesh map.

**BLE GATT** (NimBLE): service `6e400001-…` (Nordic-UART-style UUIDs), characteristics: `TX` (write, phone → node: raw packet bytes, or the node builds the header if the phone sends `type+dst+payload`), `RX` (notify: received packets + delivery status), `STATUS` (read/notify: JSON with id, battery, neighbours, radio profile).

**Serial gateway:** USB CDC at 115200, one JSON object per line, e.g. `{"ev":"rx","id":"a1b2c3d4","src":"…","hops":2,"rssi":-97,"snr":4.5,"type":"REPORT","payload":{…}}`. `edge/mesh/gateway.py` posts it to `/api/mesh/ingest`.

## 6. Console APIs (additions to the Next.js app)

| Method + path | Body / query | Does |
| --- | --- | --- |
| `POST /api/radio/ingest` | `{siteCode, channel, freq, at, durationMs, audioUrl, cleanUrl, transcript, lang, english, engines:{stt,translate,understand}, intel}` | Adds a message with `source:'radio'`, creates/updates tasks, runs the escalation rules |
| `POST /api/mesh/ingest` | `{siteCode, nodeId, hops, rssi, snr, type, payload}` | Adds a message with `source:'mesh'` |
| `GET /api/ops/[code]/stream` | — | Server-Sent Events for live updates |
| `GET /api/health` | — | SDR, edge, tiers, latency, internet; used by the health panel |
| `GET /bench` | — | Benchmark results page |
Auth: header `x-edge-token` must equal `EDGE_TOKEN` from the environment.

## 7. SDK

| Package | Contents | 10-second example |
| --- | --- | --- |
| `@rescueos/core` | Types (`Intel`, `Pack`), domain-pack loader, rules extraction, priority/escalation engine | `const intel = understandRules(text, packs.oilRig)` |
| `@rescueos/mesh` | Packet codec (encode/decode, CBOR), `LinkBle` (Web Bluetooth), `LinkSerial` (Node serialport / Web Serial) | `const link = await LinkBle.connect(); await link.sendText('Need water at gate 3')` |
| `@rescueos/edge-client` | Typed client for the ingest/query APIs; webhook verifier | `client.onIntel(i => i.priority === 'P1' && pager(i))` |
| `firmware/link-node` | PlatformIO project; `pins.h` per board (SuperMini+E22, SuperMini+Core1262, HT-CT62, Heltec V3) | `pio run -e supermini_e22 -t upload` |
| `hardware/` | WireViz YAML, BOM CSV, wiring SVGs | — |
| `packs/*.json` | `{id, name, languages, entities, hazards, keywords:{P1:[…]}, escalation:{noAckMinutes}, labels}` | Copy `packs/rescue.json`, edit, load |

Extending: a new industry = a new pack JSON (no code). A new radio source = POST to `/api/radio/ingest`. A new output = a webhook subscription.
