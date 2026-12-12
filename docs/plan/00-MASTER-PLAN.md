# RescueOS v2: master plan (24-hour build)

> **One line:** a small box that listens to any walkie-talkie fleet, cleans the
> audio, transcribes it in Indian languages, and turns the radio chatter into a live
> intelligence dashboard of tasks, triage and escalations. Next to it sits a LoRa mesh
> that lets phones send text reports where there is no cellular network.

Files in this plan:

| File | What's in it |
| --- | --- |
| `00-MASTER-PLAN.md` (this file) | Vision, architecture, workstreams, a checklist of every task and subtask, the hour-by-hour 24 h timeline, cut lines, risks |
| `01-SHOPPING-LIST.md` | Every component, down to jumper wires and heat-shrink, with quantities, specs to check and rough INR prices |
| `02-HARDWARE-WIRING.md` | Pin maps, wiring diagrams, antenna lengths, assembly steps, bring-up tests |
| `03-TECH-SPEC.md` | Radio pipeline, audio cleanup, STT/LLM cloud and local tiers, mesh protocol, packet format, APIs, SDK layout |
| `04-BENCHMARKS.md` | What to measure, how, the datasets, the harness, the results page |
| `05-USE-CASES-AND-BUSINESS.md` | Industries, the police interop demo, hardware cost (prototype and production), pricing, market, competitors, legal |

---

## 1. What we are building: three products, one platform

| Name | Hardware | Job |
| --- | --- | --- |
| **RescueOS Ear** (radio listener) | Raspberry Pi 5 + RTL-SDR Blog V3 + dipole + 7" display | Listens to every channel of a walkie-talkie fleet at once, records each transmission, cleans it, transcribes, extracts tasks and priority, and runs a local dashboard on the display. Works offline and uses the cloud when it can reach it. |
| **RescueOS Link** (LoRa node) | ESP32-C3 SuperMini + SX1262 868 MHz LoRa module + antenna, USB-C powered | A pocket radio modem. The phone connects over Bluetooth LE, speaks a report, transcribes it on the phone, and sends the **text** as a LoRa packet. Nodes relay each other's packets (mesh), so range extends hop by hop. |
| **RescueOS Console** (dashboard + SDK) | Runs on the Pi, a laptop, or the cloud | The existing Next.js command centre, extended with a radio feed, a mesh feed, industry "domain packs", benchmarks and an SDK (npm packages + firmware + wiring diagrams) so others can build on it. |

### Why this is interesting (the pitch in 4 lines)
1. Hundreds of thousands of workers on rigs, mines, ports, sites, events and police nets coordinate by walkie-talkie, and **nothing they say is recorded, searchable or summarised**.
2. Replacing those radios costs crores. RescueOS **retrofits any existing analog radio fleet** with a ₹15–25k box: it only has to listen.
3. It works **offline, in Kannada, Telugu, Hindi, Tamil and English**, with a cloud boost when internet is there.
4. Where there is no network at all, **LoRa Link** carries text reports for kilometres, phone to phone, through a self-healing mesh.

---

## 2. System architecture

```
                         ┌─────────────────────── RescueOS Ear (Raspberry Pi 5) ───────────────────────┐
  Walkie-talkies         │                                                                              │
  (any analog FM,        │  RTL-SDR V3 ──► Channelizer ──► Squelch / VAD ──► Audio cleanup ──► STT ──►  │
   446 MHz / VHF / UHF)  │  (2.4 MS/s,     (all channels    (cut each        (band-pass,      (cloud     │
   )))  )))  )))  ──────►│   dipole)        at once)         transmission)    CTCSS notch,     Sarvam →  │
                         │                                                    denoise)         local      │
                         │                                                                     Whisper/  │
                         │                                                                     Indic)     │
                         │      ┌───────────────────────────────────────────────────────────────┘        │
                         │      ▼                                                                         │
                         │  Translate (to a common language) ──► Understand (LLM: tasks, entities,         │
                         │                                         priority; cloud → local → rules)        │
                         │      │                                                                         │
                         │      ▼                                                                         │
                         │  POST /api/radio/ingest  ──►  Console (Next.js) on the 7" display + LAN        │
                         └──────────────────────────────────────────────────────────────────────────────┘
                                                                ▲
                                                                │ USB serial (gateway node)
  Phone (Chrome, /m page) ──BLE──► Link node ))) LoRa ))) Link node ))) LoRa ))) Gateway Link node ──┘
  speak → on-device or cloud STT      (relay)                (relay)               (plugged into Pi)
  → text report → BLE → LoRa packet
```

Key design choices (the reasons are in `03-TECH-SPEC.md`):
- **One SDR covers every channel at once.** All 16 Indian license-free 446 MHz channels sit inside 200 kHz, and the V3 samples 2.4 MHz, so one dongle hears all of them simultaneously.
- **LoRa carries text, never audio.** A report is ~60–150 bytes against ~30 kB for 10 s of compressed audio, about 200× smaller, so it fits LoRa's ~255-byte packets and a few hundred ms of airtime.
- **Three-tier AI everywhere: cloud → local model → rules.** The existing `lib/extract.ts` rules stay as the floor, so the system never stops working.
- **Phone ↔ LoRa over Web Bluetooth**, so the existing `/m` page talks to the node and **no native app is needed** for the demo (Chrome on Android; iOS needs the Bluefy browser).
- **Raw LoRa with our own managed-flood mesh, not LoRaWAN.** LoRaWAN is a star network that needs a gateway and a network server; we need peer-to-peer relays. (Meshtastic firmware is plan B.)

---

## 3. Decisions to make now (before shopping)

| # | Decision | Recommendation | Why |
| --- | --- | --- | --- |
| D1 | LoRa frequency | **865–867 MHz (India IN865)**, SX1262 module | License-free band in India for LoRa. Do **not** buy 915 MHz (US) or 433 MHz Ra-02 by mistake. |
| D2 | LoRa chip | **SX1262** (e.g. Ebyte E22-900M22S, Waveshare Core1262-868M, or Heltec HT-CT62, which is ESP32-C3 + SX1262 on one module) | Newer, more sensitive, lower RX current than SX1276/RFM95W. RadioLib supports both. |
| D3 | Mesh firmware | **Own RadioLib managed-flood mesh** (≈300 lines), Meshtastic as plan B | We own the protocol and the SDK story. Meshtastic is ready-made if ours slips. |
| D4 | Where the AI runs | **Pi = capture + cleanup + dashboard; laptop = local STT/LLM fallback server; cloud = Sarvam** | A Pi 5 runs whisper small at roughly real time at best and a 1–3B LLM slowly. A laptop with a GPU or Apple Silicon makes the "offline" demo fast. Benchmark both and show the numbers. |
| D5 | PC or Pi first | **Develop on the laptop, deploy on the Pi from hour ~14** | RTL-SDR works the same on Linux/macOS/Windows. Move to the Pi once the pipeline works. |
| D6 | Walkie-talkies for demo | 2–3 **license-free 446 MHz** handsets, analog FM, CTCSS off | Legal to use in India without a license (446.0–446.2 MHz; check the current WPC rule). Digital/encrypted radios can't be transcribed. |
| D7 | Cloud STT/LLM | **Sarvam** (already integrated: `saaras` STT, `sarvam-105b`, `mayura`), optionally Claude/OpenAI as a second cloud | Strong on Kannada, Telugu, Hindi. Key goes in `.env`. |
| D8 | Team split | 4 people ideal: Radio/edge (A), AI (B), LoRa firmware + hardware (C), Console + SDK + business (D) | See section 5. With 2 people: A+B and C+D. |

---

## 4. Full task checklist (every feature → subtasks)

Legend: **[M]** must-have for the demo · **[S]** should-have · **[C]** could-have / stretch.
Owners: A = Radio/edge, B = AI, C = LoRa + hardware, D = Console/SDK/business.

### 4.1 Workstream A: radio capture (RescueOS Ear) — owner A
- [ ] **[M] A1. SDR bring-up on the laptop**
  - [ ] Install `rtl-sdr` tools (`apt install rtl-sdr` / `brew install librtlsdr`); on Linux blacklist `dvb_usb_rtl28xxu`
  - [ ] `rtl_test -t` sees the dongle (R820T tuner)
  - [ ] Sanity check with FM broadcast: `rtl_fm -f 98.3M -M wbfm -s 200k -r 48k - | play -r 48k -t raw -e s -b 16 -c 1 -`
  - [ ] Set the dipole to ~16 cm per side and mount it vertically (see `02-HARDWARE-WIRING.md`)
  - [ ] Key a walkie on 446.00625 MHz (PMR ch 1), hear it with `rtl_fm -f 446.00625M -M fm -s 12.5k -l 50 -g 30`
  - [ ] Find the gain that is good but not overloaded with the walkie at 3 m (try 20–35 dB, no AGC)
  - [ ] Check the frequency error (PPM): the V3 has a 1 PPM TCXO, so it is usually under 2 PPM. Note the value.
- [ ] **[M] A2. Multichannel capture**
  - [ ] Install **RTLSDR-Airband** (`rtl_airband`), multichannel NFM mode, centre 446.1 MHz, channels 446.00625 … 446.19375 (16 × 12.5 kHz)
  - [ ] Per-channel squelch; write one WAV per transmission (`split_on_transmission = true`) to `/var/rescueos/clips/ch{N}/{timestamp}.wav`
  - [ ] Fallback if Airband is a pain: Python `pyrtlsdr` + numpy FFT channelizer (in `edge/radio/channelizer.py`), or N × `rtl_fm` (one channel at a time, scanning)
  - [ ] Config file `edge/config/channels.yaml`: frequency, name ("Rig deck", "Rescue team 2"), language hint, squelch
  - [ ] Map frequency to channel to team in the dashboard
- [ ] **[M] A3. Clip watcher + queue**
  - [ ] `edge/radio/watcher.py`: inotify/watchdog on the clips folder, drop clips < 0.4 s (squelch blips), push to a job queue (SQLite or Redis-less in-process queue)
  - [ ] Keep the raw clip; save the cleaned clip next to it; the dashboard can play both (great for the demo: before/after)
- [ ] **[S] A4. Digital radio (DMR) decode** using `dsd-fme` for unencrypted DMR. Only mention for the pitch if time is short.
- [ ] **[S] A5. Run as services**: `systemd` units for `rtl_airband`, `rescueos-edge`, `rescueos-console`; autostart Chromium in kiosk mode on the 7" display
- [ ] **[C] A6. Radio gateway TX** (cross-language relay): Pi audio out → walkie mic via a VOX/PTT cable, a GPIO-driven optocoupler keys PTT, and the box speaks the translated message on the air. Only on a channel you are licensed to transmit on.

### 4.2 Workstream B: audio + AI pipeline — owner B
- [ ] **[M] B1. Audio cleanup chain** (`edge/audio/clean.py`)
  - [ ] Resample to 16 kHz mono
  - [ ] High-pass at 300 Hz (removes CTCSS tones of 67–250 Hz and hum), low-pass at 3.4 kHz (radio voice band)
  - [ ] Trim the squelch tail/noise burst at the end (last 150–250 ms when the energy spikes)
  - [ ] Neural denoise: **RNNoise** (tiny, real time on the Pi) as default; **DeepFilterNet3** as the "high quality" option (laptop); `noisereduce` spectral gating as a no-dependency fallback
  - [ ] Loudness normalise (−20 LUFS) and soft-limit clipping
  - [ ] Silero VAD to cut silence and reject clips with no speech
  - [ ] Note: the "small LLM filter" in the brief is really a **small neural denoiser** (RNNoise ≈ 60k params, DeepFilterNet ≈ 2M). Say "neural speech enhancement" in the pitch.
- [ ] **[M] B2. Speech-to-text, cloud tier**
  - [ ] Reuse `lib/sarvam.ts` → Sarvam STT (`saaras`) with the language hint or auto-detect; covers Kannada, Telugu, Hindi, Tamil, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Odia, English (check the model's current list)
  - [ ] Pass domain keyterms (place names, equipment names) as in `speechToText()`
  - [ ] Timeout 8 s → fall to local
- [ ] **[M] B3. Speech-to-text, local tier** (`edge/stt/server.py`, FastAPI)
  - [ ] **faster-whisper** (`small` or `medium`, int8) for English/Hindi + auto language ID; **whisper.cpp** build on the Pi (`base`/`small` q5)
  - [ ] **AI4Bharat IndicConformer** (NeMo/ONNX) for Kannada and Telugu, where Whisper is weak
  - [ ] Router: language ID (Whisper LID or the channel's language hint) → best local model for that language
  - [ ] Return `{text, lang, confidence, engine, ms}`
- [ ] **[M] B4. Translation to a common language**
  - [ ] Cloud: Sarvam `mayura`/translate (already in `lib/sarvam.ts`)
  - [ ] Local: **IndicTrans2 distilled (≈200M)** on the laptop; on the Pi only if it benchmarks OK
  - [ ] Keep the original plus the translation; the dashboard shows both
- [ ] **[M] B5. Understanding: text → structured intelligence**
  - [ ] Generalise `Fields` into a domain-pack schema: `{ kind: task|incident|status|request|chatter, priority P1–P4, entities{people, location, equipment, hazard, quantity}, assignee, due, escalate: bool, summary }`
  - [ ] Cloud LLM: Sarvam-105b (existing) or Claude with JSON output and a field-by-field validator (same pattern as `understand()`)
  - [ ] Local LLM: **Ollama** on the laptop with Qwen3 4B / Gemma 3 4B (Pi 5: 1B–1.7B models, slower); prompt with the domain pack + few-shot examples; constrain to JSON (Ollama `format: json` / grammar)
  - [ ] Rules floor: extend `lib/extract.ts` with domain keyword packs (oil rig: "H2S", "gas", "man down", "kick"; mining: "roof fall", "methane"; and so on)
  - [ ] Never rank below the rules' urgency (keeps the current safety property)
- [ ] **[M] B6. Group intelligence (rolling)**
  - [ ] Merge duplicates across channels (same location/entity within N minutes), reusing the store's duplicate logic
  - [ ] Task lifecycle from speech: "copy, on it" → in progress, "done / cleared" → closed (reuse `ackFromSpeech()`)
  - [ ] Escalation rules: P1 keyword, or the same hazard heard ≥2 times, or no acknowledgement in N minutes → alarm on the dashboard + push
  - [ ] Shift summary every 15 min + on demand: "what happened on Deck B since 2 pm?" (reuse `AskBox` and `lib/answers.ts`)
- [ ] **[S] B7. On-phone transcription for Link** (phone → LoRa)
  - [ ] Path 1 (works now): browser `SpeechRecognition` on Chrome Android, which works offline for some languages if the offline pack is installed
  - [ ] Path 2: whisper in the browser (transformers.js / whisper-web, `tiny`/`base` multilingual, WASM/WebGPU), with honest latency numbers
  - [ ] Path 3: Sarvam STT when the phone has internet
- [ ] **[C] B8. Speaker/unit identification** from the channel + call signs heard ("Rig 2 to control").

### 4.3 Workstream C: LoRa mesh (RescueOS Link) — owner C
- [ ] **[M] C1. Hardware assembly** of 3 nodes (minimum 2; 3 to show a relay hop). Wiring in `02-HARDWARE-WIRING.md`.
  - [ ] Solder headers on the ESP32-C3 SuperMini and the LoRa module (or use an adapter board)
  - [ ] Wire SPI + BUSY + DIO1 + RST + 3V3 + GND on a breadboard
  - [ ] **Antenna on before power. Always.** (Transmitting without an antenna can damage the SX1262 PA.)
  - [ ] 100 µF + 100 nF capacitors across the module's 3V3/GND
- [ ] **[M] C2. Firmware skeleton** (`firmware/link-node/`, PlatformIO, Arduino-ESP32 3.x, RadioLib)
  - [ ] Board `esp32-c3-devkitm-1`; enable `ARDUINO_USB_CDC_ON_BOOT=1` for the serial monitor over native USB
  - [ ] RadioLib `SX1262` init: 865.0625 MHz (or 866.0–867.0), BW 125 kHz, SF9, CR 4/5, sync word 0x12 (private), 14–22 dBm, TCXO voltage (1.8 V for E22 modules; 0 if none; check the module)
  - [ ] Ping-pong test between 2 nodes; print RSSI/SNR
- [ ] **[M] C3. Mesh protocol** (spec in `03-TECH-SPEC.md` §5)
  - [ ] 16-byte header: version, type, msgId (32-bit random), src, dst (0xFFFFFFFF = broadcast), hop limit, hops taken, flags
  - [ ] Managed flood: on RX, if the msgId is in the dedup cache (64 entries) → drop; else deliver if for me, and if hopLimit > 0 → wait random 50–400 ms (scaled by SNR: better SNR waits longer, so far nodes relay first) → if a neighbour already rebroadcast the same msgId meanwhile → cancel; else rebroadcast with hopLimit−1
  - [ ] Unicast ACK (type ACK, travels back by flood); retry 3× with backoff
  - [ ] Channel activity detection (CAD) before TX (listen before talk)
  - [ ] Payload types: TEXT, REPORT (compact CBOR of the Fields), POSITION, ACK, HELLO/beacon (neighbour table with RSSI/SNR), TELEMETRY (battery)
- [ ] **[M] C4. BLE bridge on the node**
  - [ ] NimBLE-Arduino GATT service `RescueOS Link`: characteristic TX (write from phone), RX (notify to phone), STATUS (node id, battery, neighbours)
  - [ ] Frame = the same packet bytes as on air (the phone builds packets; the node just forwards) → one codec shared in TS and C++
- [ ] **[M] C5. Gateway mode**: one node on USB serial to the Pi/laptop, newline-delimited JSON or COBS-framed binary; `edge/mesh/gateway.py` (or Node) → `POST /api/mesh/ingest` → appears on the dashboard
- [ ] **[M] C6. Phone side** in `/m` (Web Bluetooth): Connect button → pair → send a report as LoRa text → see delivery ✓✓ (ACK) and hop count; receive broadcasts. Needs HTTPS (`npm run dev:https`) and Chrome on Android.
- [ ] **[S] C7. Status LED + button**: GPIO8 LED blinks on TX/RX; BOOT button (GPIO9) sends an SOS beacon with the last position
- [ ] **[S] C8. Range test** with 3 nodes (one at a window, one down the street) → numbers for `04-BENCHMARKS.md`
- [ ] **[C] C9. Encryption**: AES-128-CTR payload with a per-network key (mbedTLS is on the ESP32-C3)
- [ ] **[C] C10. Battery node**: 18650 + TP4056 USB-C charger + protection, deep sleep with a duty-cycled listener

### 4.4 Workstream D: Console, SDK, business — owner D
- [ ] **[M] D1. Ingest APIs** in the existing Next.js app
  - [ ] `POST /api/radio/ingest` `{ siteCode, channel, freq, at, durationMs, audioUrl, transcript, lang, english, engine, fields }`
  - [ ] `POST /api/mesh/ingest` `{ siteCode, nodeId, hops, rssi, snr, payload }`
  - [ ] Both call `say()` in `lib/store.ts` with a new `source: 'radio' | 'mesh' | 'phone'`
  - [ ] Server-Sent Events (or the existing polling) for the live update
- [ ] **[M] D2. Radio feed view**: live transcript "chat" per channel with ▶ play raw / ▶ play cleaned, language badge, engine badge (cloud/local/rules), confidence, English line
- [ ] **[M] D3. Intelligence board** (generalised command centre): task queue P1–P4, open escalations, workers/units with last-heard time, "Ask" box, shift summary card
- [ ] **[M] D4. Domain packs** `packs/*.json`: rescue (existing), oil rig, mining, construction, events/security, police interop. Each pack has entity types, keywords, priority rules, escalation timers, labels, dashboard title. A pack picker on the operation-start screen.
- [ ] **[M] D5. Kiosk layout for the 7" display** (1024×600): big priority tiles, last 5 transmissions, alarm banner
- [ ] **[M] D6. Pipeline health panel**: SDR connected, clips/min, STT tier in use (cloud/local), latency p50/p95, internet status. Judges love seeing the fallback switch live.
- [ ] **[S] D7. SDK packages** (see `03-TECH-SPEC.md` §7)
  - [ ] `@rescueos/core`: types, domain packs, rules extraction (moved from `lib/`)
  - [ ] `@rescueos/mesh`: packet codec (TS) + Web Bluetooth client + serial gateway client
  - [ ] `@rescueos/edge-client`: typed client for the ingest/query APIs + webhooks
  - [ ] `firmware/link-node`: PlatformIO project; `hardware/`: wiring (WireViz YAML → SVG), BOM CSV
  - [ ] READMEs with 10-line quickstarts; `examples/police-interop`, `examples/oil-rig`
- [ ] **[S] D8. Benchmarks page** `/bench` reading `bench/results/*.json` (see `04-BENCHMARKS.md`)
- [ ] **[M] D9. Pitch**: update `docs/PITCH.md` + deck: problem, demo, architecture, benchmarks, business, ask
- [ ] **[M] D10. Demo script** (update `docs/DEMO.md`): the 3-minute live run (section 7 below)
- [ ] **[C] D11. Webhooks/MQTT out** (to SCADA, Slack, WhatsApp, SMS), PDF incident report export

### 4.5 Cross-cutting
- [ ] **[M]** `.env` handling: `SARVAM_API_KEY`, `LOCAL_AI_URL`, `EDGE_TOKEN` (shared secret on the ingest APIs)
- [ ] **[M]** Offline mode switch for the demo (pull the Wi-Fi / toggle) → watch the tier badges change from cloud to local
- [ ] **[S]** Persist to SQLite on the Pi (state is in memory today)
- [ ] **[S]** CI: keep `npm test`; add Python tests for the codec and cleanup; add a firmware build job (`pio run`)

---

## 5. 24-hour timeline (4 people; T+0 = start)

| Time | A: Radio/edge | B: AI | C: LoRa + hardware | D: Console/SDK/biz |
| --- | --- | --- | --- | --- |
| **T+0–1** | All: agree on the decisions in §3, the API contracts (§D1) and the packet format. Check the parts against `01-SHOPPING-LIST.md`. Assign owners. | | | |
| T+1–3 | A1: SDR bring-up, hear the walkie | B1: cleanup chain on sample clips (record 20 clips from the radios first, with A) | C1: solder + wire 3 nodes; C2: ping-pong | D1: ingest APIs + `source` field; mock radio events |
| T+3–6 | A2: multichannel Airband, clips per transmission | B2+B3: cloud STT, local faster-whisper server; language router | C3: mesh flood + dedup + ACK | D2: radio feed view with play raw/clean |
| T+6–9 | A3: watcher → B's pipeline → D's ingest (**first end-to-end: walkie → dashboard**) 🎯 | B4+B5: translate + understand (cloud/local/rules) | C4: BLE GATT bridge; C5: serial gateway | D4: domain packs (rescue, oil rig, police) |
| T+9–10 | **Integration checkpoint**: all demo the end-to-end path; fix the contracts | | | |
| T+10–14 | A4/A5: systemd, kiosk; start moving to the Pi | B6: dedup, escalation, summaries; B7 on-phone STT | C6 (with D): Web Bluetooth in `/m`; first phone → LoRa → dashboard 🎯 | D3/D5/D6: intelligence board, 7" kiosk layout, health panel |
| T+14–16 | **Everything on the Pi**; benchmark the Pi vs the laptop | Build the benchmark dataset (`04-BENCHMARKS.md`) | C8: range test outside (3 nodes, 1 relay hop) | D7: SDK package split + READMEs |
| T+16–18 | 💤 Take shifts: 2 people sleep 2 h each between T+16 and T+20 | | | |
| T+18–20 | Fixes, robustness (USB unplug, no internet) | Run benchmarks → `bench/results` | C7, C9 if ahead; firmware README + flashing guide | D8: `/bench` page; business slides from `05-USE-CASES-AND-BUSINESS.md` |
| T+20–22 | **Feature freeze at T+20.** Full demo rehearsals ×3, timed. Record a backup demo video. | | | |
| T+22–24 | Polish the deck, README, screenshots; rehearse the Q&A; pack the hardware; charge everything | | | |

With **2 people**: person 1 does A + B (radio → AI → ingest), person 2 does C + D (LoRa + console). Drop everything marked [S]/[C] except B6 and D6.

### Milestones (check these off out loud)
1. 🎯 T+3: a walkie is heard through the SDR on the laptop
2. 🎯 T+9: walkie → transcript → task on the dashboard
3. 🎯 T+14: phone → BLE → LoRa → relay → gateway → dashboard
4. 🎯 T+16: everything runs on the Pi with the 7" display, offline
5. 🎯 T+20: benchmarks + deck done; feature freeze

---

## 6. Cut lines (what to drop, in order, if time runs out)

1. A6 radio TX gateway, C9 encryption, C10 battery, D11 webhooks
2. A4 DMR, B8 speaker ID
3. B7 in-browser Whisper → use Chrome's built-in recognition or cloud on the phone
4. IndicConformer → use Whisper local + Sarvam cloud, and show Kannada/Telugu through the cloud tier only (say so honestly)
5. Own mesh firmware → flash **Meshtastic** on Heltec/ESP32-C3 boards and use its serial API for the gateway
6. Running on the Pi → run on the laptop and show the Pi benchmark numbers only

**Never cut:** walkie → dashboard live, the cloud → local fallback switch, at least a 2-node LoRa link, the benchmark table, the business slide.

---

## 7. The 3-minute demo

1. **(0:00)** "Walkie-talkies carry the most important words on a work site, and nobody records them." Show the box: Pi + display + SDR dipole.
2. **(0:20)** A teammate keys a walkie in **Kannada**: "Deck B, gas reading high near pump 3, two men there, send safety team." Within ~3 s the 7" display shows: transcript (Kannada) → English → **P1 task: gas hazard, pump 3, 2 people, assign safety team**, with an alarm banner.
3. **(0:50)** A second walkie in **Telugu** on another channel: "Safety team copy, going to pump 3." The task flips to *in progress*, assigned to the safety team. Play the raw clip vs the cleaned clip (the noise difference is audible).
4. **(1:20)** **Pull the internet.** The health panel switches from **cloud → local**. Speak in Hindi; it still works, a little slower. Show the latency numbers.
5. **(1:50)** **Police interop pack**: Karnataka officer (Kannada) + AP officer (Telugu) on the same net, and each sees the other's words in their own language plus English.
6. **(2:15)** **LoRa Link**: a phone with no SIM, speak → text → BLE → LoRa → relay node (held by a teammate at the back of the room) → gateway → appears on the dashboard with "2 hops, −97 dBm".
7. **(2:40)** Benchmarks slide (WER before/after cleanup, latency, LoRa range) → business slide (₹ cost, pricing, markets) → the SDK: "anyone can build their own pack."

---

## 8. Top risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Parts not available in time | Buy at the start from a local market (SP Road Bengaluru, Lamington Road Mumbai, Ritchie Street Chennai, Lajpat Rai Market Delhi, Abids/CTC Secunderabad) or same-day delivery (Robu, Robocraze, Amazon). Buy 1 spare of every cheap part. |
| SDR overloaded by a walkie 1 m away | Lower the gain to 10–20 dB, move the radios 3–5 m away, set the walkies to low power |
| Kannada/Telugu local STT is poor | Use Sarvam as the primary for these, show local WER honestly in benchmarks, and position IndicConformer as the roadmap |
| Pi too slow for local AI | Laptop as the local AI server on the same LAN (still "offline": no internet needed). Show the Pi numbers in benchmarks. |
| Web Bluetooth trouble | Fallback: the phone talks to the node over USB-OTG serial (Web Serial on Chrome Android), or demo from a laptop with Web Bluetooth |
| LoRa nodes fail on the day | Build 4, bring 3. Flash a known-good firmware as a backup binary. Keep Meshtastic images ready. |
| Venue RF noise / Wi-Fi down | The whole system is offline-first. Bring a travel router so the Pi, the laptop and the phones are on one LAN. |
| Legality questions from judges | The box only records the customer's own channels, which they are licensed for (or license-free 446 MHz). See the legal section in `05-USE-CASES-AND-BUSINESS.md`. |

---

## 9. What you need right now (one-glance list)

The full details are in `01-SHOPPING-LIST.md`. The minimum to start:

- [x] RTL-SDR Blog V3 + dipole kit (you have it)
- [ ] Raspberry Pi 5 (8 GB) + 27 W USB-C PD power supply + active cooler + 64 GB A2 microSD
- [ ] 7" display (official Touch Display 2, or HDMI 1024×600) + cable
- [ ] 3–4 × ESP32-C3 SuperMini
- [ ] 3–4 × SX1262 **868 MHz** LoRa modules + 868 MHz antennas + u.FL→SMA pigtails if needed
- [ ] 3–4 half-size breadboards, 1 pack each of M-M/M-F/F-F jumpers, pin headers, 100 µF + 100 nF capacitors
- [ ] 3–4 USB-C cables (data-capable!) + USB-C power banks / chargers
- [ ] 2–3 license-free 446 MHz walkie-talkies + batteries
- [ ] A soldering iron kit, solder, flux, a multimeter
- [ ] A travel Wi-Fi router, a USB hub, an extension board
- [ ] A Sarvam API key in `.env`; Ollama + models downloaded on the laptop **before** the event (multiple GB)
