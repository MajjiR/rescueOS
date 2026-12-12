# Shopping list (bill of materials)

Every part for the hackathon prototype, down to the jumper wires.

- **Qty** is what to buy. It includes spares where a part is cheap or easy to break.
- **Price** is an approximate Indian retail price (Robu.in, Robocraze, Amazon.in, local markets) in INR. Prices move, especially for Raspberry Pi boards and memory, so **check on the day**. These numbers are for budgeting, not quotes.
- ✅ = you already have it.
- ⚠️ = an easy mistake to make when buying. Read the "Check" column.

---

## A. RescueOS Ear (the radio listening box)

| # | Part | Qty | Check before buying | ≈ ₹ each |
| --- | --- | --- | --- | --- |
| A1 | **RTL-SDR Blog V3** (RTL2832U + R820T2, 1 PPM TCXO, SMA) ✅ | 1 | You have it. A V4 also works if you buy a second one later (it needs a newer driver). | 3,500–4,500 |
| A2 | **RTL-SDR Blog dipole antenna kit** ✅ | 1 | Includes 2 telescopic + 2 short elements, a mount, a 3 m RG174 extension, a suction mount and a tripod | (with A1) |
| A3 | **Raspberry Pi 5, 8 GB** | 1 | 8 GB, not 4 GB: local models need RAM. A 16 GB board is better if the budget allows. A Pi 4 8 GB works but is ~2–3× slower. | 9,000–12,000 |
| A4 | **Official Raspberry Pi 27 W USB-C PD power supply (5.1 V 5 A)** | 1 | ⚠️ A phone charger causes under-voltage warnings and USB power limits (the SDR + display need the current) | 1,000–1,400 |
| A5 | **Official Pi 5 Active Cooler** (or a case with a fan) | 1 | Whisper/LLMs keep the CPU at 100%; without cooling it throttles | 450–700 |
| A6 | **microSD 64 GB, A2, U3** (SanDisk Extreme / Samsung PRO Plus) | 2 | One spare with a cloned image. Optional upgrade: NVMe HAT + 256 GB NVMe SSD (much faster model loading). | 700–1,000 |
| A7 | **7" display**: official **Raspberry Pi Touch Display 2** (DSI, 720×1280) **or** a Waveshare 7" HDMI 1024×600 capacitive touch | 1 | DSI: needs the Pi 5 DSI ribbon (included with Display 2). HDMI: needs a **micro-HDMI → HDMI** cable (A8) and USB for touch. | 5,500–8,000 |
| A8 | **Micro-HDMI → HDMI cable** (short, 30 cm–1 m) | 1 (+1 for a monitor) | ⚠️ The Pi 5 has **micro**-HDMI, not mini | 250–400 |
| A9 | **Case for Pi 5 + display** (or a 3D-printed/acrylic stand) | 1 | Optional for the demo. Leave room for the cooler. | 500–1,500 |
| A10 | **USB 2.0/3.0 extension cable, male-female, 1–2 m** | 1 | Moves the SDR away from the Pi's RF noise and stops the dongle blocking other ports | 200–350 |
| A11 | **Powered USB hub (4-port)** | 1 | Optional; useful if you add a USB mic, keyboard, LoRa gateway node and the SDR together | 800–1,500 |
| A12 | **USB keyboard + mouse** (or a combo) | 1 | For setup; afterwards use SSH | 500–900 |
| A13 | **microSD card reader** | 1 | To flash Raspberry Pi OS from the laptop | 150–300 |
| A14 | **SMA male → SMA female extension / adapters** | 1 set | The V3 has an SMA female; the kit's cable fits. Spare adapters help when you change antennas. | 200–400 |
| A15 | **USB sound card + 3.5 mm cables** | 1 | Only for the stretch radio TX gateway (A6 in the plan), audio out to a walkie | 300–500 |
| A16 | **Optocoupler PC817 + 1 kΩ resistor + 2.5 mm/3.5 mm plug (Kenwood K-plug)** | 1 set | Only for the stretch radio TX gateway: keys the walkie's PTT from a Pi GPIO | 100–250 |

**Ear subtotal (excluding what you have): ≈ ₹18,000–26,000**

---

## B. RescueOS Link (LoRa mesh nodes): buy for **4 nodes** (3 for the demo + 1 spare)

### B-1. Core electronics (per node × 4)

| # | Part | Qty (for 4 nodes) | Check before buying | ≈ ₹ each |
| --- | --- | --- | --- | --- |
| B1 | **ESP32-C3 SuperMini** (USB-C on board, 3.3 V LDO, 4 MB flash) | 5 (1 spare) | ⚠️ USB-C on the board **is** the "Type-C power connector". Make sure the listing says ESP32-**C3** (RISC-V, BLE 5) and not ESP8266. Some clones have a weak antenna; that's fine for BLE at 1–2 m. | 200–350 |
| B2 | **SX1262 LoRa module, 868 MHz (850–930 MHz)**: Ebyte **E22-900M22S** (22 dBm, SMD, stamp holes) **or** Waveshare **Core1262-868M** (2.54 mm pins, breadboard friendly) **or** an RFM95W 868 MHz (SX1276, older but common) | 5 (1 spare) | ⚠️ **868/900 MHz version only.** Not 433 MHz (Ra-02/E22-400) and not 2.4 GHz (SX1280). For a breadboard prefer a module **with 2.54 mm headers or a breakout board**; SMD stamp modules (E22-900M22S, Ra-01SH) need an adapter PCB or careful soldering. | 600–1,300 |
| B2-alt | **Heltec HT-CT62** (ESP32-C3 + SX1262 on one module) or a **Heltec WiFi LoRa 32 V3** (ESP32-S3 + SX1262 + OLED, USB-C, antenna included) | 4 | **Easiest option if available**: no wiring, works with our firmware and with Meshtastic (plan B). The V3 is an S3, not a C3, which is fine (the firmware supports both via a pin map). | 1,200–2,500 |
| B3 | **868 MHz antenna** (3 dBi spring or rubber-duck, SMA or u.FL) | 5 | ⚠️ It must match the module connector: **u.FL/IPEX** on most SMD modules. Buy **u.FL → SMA female pigtails (B4)** and SMA rubber ducks for better range. | 150–400 |
| B4 | **u.FL (IPEX1) → SMA female bulkhead pigtail, 10–15 cm** | 5 | Check IPEX **1** (not IPEX 4/MHF4) to match the module | 80–150 |
| B5 | **Breakout/adapter board for the SMD LoRa module** (if you bought E22/Ra-01SH) | 5 | E.g. "E22 adapter board" or a generic 2.54 mm stamp-hole breakout | 50–150 |

### B-2. Prototyping and wiring

| # | Part | Qty | Check | ≈ ₹ |
| --- | --- | --- | --- | --- |
| B6 | **Half-size breadboard (400 tie-points)** | 5 | One per node + 1 spare. Full-size (830) is fine too. | 60–120 each |
| B7 | **Jumper wires, Male-Male, 20 cm, 40-pin ribbon** | 1 pack | | 80–150 |
| B8 | **Jumper wires, Male-Female, 20 cm, 40-pin** | 1 pack | For modules with male headers | 80–150 |
| B9 | **Jumper wires, Female-Female, 20 cm, 40-pin** | 1 pack | For module-to-module without a breadboard | 80–150 |
| B10 | **Breadboard jumper wire kit (pre-cut, 140 pcs)** | 1 | Neat, short links that don't fall out | 150–250 |
| B11 | **Male pin headers, 2.54 mm, 1×40 breakaway** | 10 strips | To solder onto the SuperMini and the modules | 10–20 each |
| B12 | **Female pin headers, 2.54 mm, 1×40** | 4 strips | For a socket on a perfboard so boards can be swapped | 20–30 each |
| B13 | **Perfboard / dot PCB, 5×7 cm** | 5 | Once the breadboard version works, solder a compact node (optional) | 30–60 each |
| B14 | **Electrolytic capacitor 100 µF 16 V** | 10 | Across 3V3/GND at the LoRa module (TX current spikes ~120 mA) | 3–5 each |
| B15 | **Ceramic capacitor 100 nF (0.1 µF)** | 20 | Decoupling next to the module's VCC pin | 1–2 each |
| B16 | **Resistor kit (1/4 W, 10 Ω–1 MΩ assortment)** | 1 kit | 10 kΩ pull-ups on NSS/RST, 100 kΩ + 100 kΩ battery divider, 330 Ω LED | 150–300 |
| B17 | **5 mm LEDs (assorted) + 330 Ω** | 10 | Status LED if you don't use the on-board one | 2–3 each |
| B18 | **Tactile push buttons 6×6 mm** | 10 | SOS button per node | 2–3 each |
| B19 | **Slide switch (SPDT)** | 5 | Power switch for battery nodes | 5–10 each |

### B-3. Power (USB-C) for the nodes

| # | Part | Qty | Check | ≈ ₹ |
| --- | --- | --- | --- | --- |
| B20 | **USB-C to USB-A / C-to-C cables, data-capable, 1 m** | 6 | ⚠️ Many cheap cables are **charge-only** and the board won't show up for flashing. Label the data cables. | 100–250 each |
| B21 | **Small USB power banks (5,000–10,000 mAh)** | 3 | ⚠️ Some power banks **auto-switch off** below ~50–100 mA; a node draws ~20–40 mA idle. Pick one with a "low-current/always-on" mode, or keep a ~100 mA load (LED + resistor). | 600–1,200 each |
| B22 | **USB wall chargers (5 V 2 A)** | 2 | For the gateway node and the bench | 200–400 each |
| B23 | *(Optional battery node)* **18650 Li-ion cell (genuine, protected)** | 2 | Samsung/LG/Molicel. Avoid "9900 mAh" fakes. | 250–400 each |
| B24 | *(Optional)* **18650 holder with leads** | 2 | | 30–60 each |
| B25 | *(Optional)* **TP4056 USB-C charger module with protection (DW01 + FS8205)** | 3 | ⚠️ Get the version **with** protection (6 pins: B+, B−, OUT+, OUT−) | 30–60 each |
| B26 | *(Optional)* **3.3 V LDO (HT7333 / MCP1700) or feed the 5V pin through a boost** | 2 | The SuperMini's on-board LDO accepts 3.7–4.2 V on the 5V pin with some drop-out; a dedicated low-dropout LDO is cleaner | 20–40 each |

**Link subtotal (4 nodes, DIY route): ≈ ₹7,000–11,000.** Heltec route: ≈ ₹6,000–10,000 plus antennas.

---

## C. Radios for the demo

| # | Part | Qty | Check | ≈ ₹ |
| --- | --- | --- | --- | --- |
| C1 | **License-free 446 MHz walkie-talkies (PMR-type, analog FM)** | 2–3 (pairs are usually sold as 2) | ⚠️ Must be analog FM, **not DMR/digital**. In India, low-power use in **446.0–446.2 MHz** is license-free (check the current WPC notification). Avoid buying Baofeng UV-5R/BF-888S for transmitting: they cover bands that need a license in India. | 1,500–4,000 per pair |
| C2 | **Spare AA/AAA batteries or charging cradles** | as needed | Radios die mid-demo; charge everything at T+22 | 200–500 |
| C3 | *(Optional)* **Earpiece/headset with PTT (Kenwood K-plug)** | 1 | Only if doing the TX gateway | 300–600 |

---

## D. Tools and bench gear

| # | Part | Qty | Check | ≈ ₹ |
| --- | --- | --- | --- | --- |
| D1 | **Temperature-controlled soldering iron (60 W) + stand + fine conical/chisel tips** | 1 | Pinecil / TS101 / a 60 W adjustable station | 800–3,500 |
| D2 | **Solder wire 0.6–0.8 mm, 63/37 with a flux core** | 1 roll | | 200–400 |
| D3 | **Flux pen / paste + solder wick (desoldering braid)** | 1 each | Essential for SMD stamp modules | 150–300 |
| D4 | **Digital multimeter** | 1 | Check 3.3 V rails, continuity, shorts before powering | 500–1,200 |
| D5 | **Wire stripper + flush cutter + needle-nose pliers + tweezers** | 1 set | | 400–800 |
| D6 | **Helping hands / PCB holder** | 1 | | 250–500 |
| D7 | **Heat-shrink tubing kit + electrical tape** | 1 | | 150–300 |
| D8 | **Hot glue gun + sticks** | 1 | Strain relief for antenna pigtails | 200–400 |
| D9 | **Double-sided tape, zip ties, Velcro strips** | 1 each | Mount the SDR/dipole and nodes | 150–300 |
| D10 | **Label maker or masking tape + marker** | 1 | Label node IDs (N1–N4), cables (DATA), radios (CH1/CH2) | 50–1,500 |
| D11 | **Anti-static mat or at least a wrist strap** | 1 | | 200–600 |
| D12 | **USB-C power meter (inline)** | 1 | Shows the current draw of the nodes and the Pi; useful for battery benchmarks | 400–900 |

## E. Network and venue

| # | Part | Qty | Check | ≈ ₹ |
| --- | --- | --- | --- | --- |
| E1 | **Travel Wi-Fi router** (e.g. TP-Link TL-WR902AC / GL.iNet) | 1 | One private LAN for the Pi, the laptop and the phones; venue Wi-Fi is unreliable and often blocks device-to-device traffic | 1,800–3,500 |
| E2 | **Ethernet cable, 1–2 m** | 2 | Pi ↔ router for stability | 100–200 |
| E3 | **Extension board, 4–6 sockets, with a long cord** | 2 | | 300–600 |
| E4 | **Mobile hotspot SIM / phone with data** | 1 | For the "cloud tier" part of the demo | — |
| E5 | **An Android phone with Chrome** (for Web Bluetooth) | 2 | ⚠️ iPhone Safari has **no Web Bluetooth**; use the Bluefy browser on iOS or an Android phone | — |

## F. Software and accounts (free, but do them **before** the clock starts)

- [ ] Raspberry Pi Imager → **Raspberry Pi OS 64-bit (Bookworm or newer)**, SSH enabled, Wi-Fi set, hostname `rescueos-ear`
- [ ] Laptop: Node.js 22+, Python 3.11+, `git`, VS Code + **PlatformIO** extension
- [ ] Drivers: `rtl-sdr`, `sox`, `ffmpeg`; on Windows **Zadig** (WinUSB driver for the dongle)
- [ ] **RTLSDR-Airband** source (build on the Pi: `cmake -DNFM=ON ..`)
- [ ] Python: `faster-whisper`, `silero-vad`, `noisereduce`, `pyrnnoise`/`rnnoise` binding, `deepfilternet`, `fastapi`, `uvicorn`, `watchdog`, `pyserial`, `jiwer` (WER), `pyrtlsdr`, `numpy`, `scipy`
- [ ] **Pre-download the models** (each is hundreds of MB to several GB; venue Wi-Fi will not do it):
  - [ ] Whisper `small` and `medium` (faster-whisper CTranslate2 format) + whisper.cpp `ggml-base`/`ggml-small` for the Pi
  - [ ] AI4Bharat IndicConformer (Kannada, Telugu, Hindi)
  - [ ] IndicTrans2 distilled (indic-en, en-indic)
  - [ ] Ollama: `qwen3:4b`, `gemma3:4b`, `qwen3:1.7b` (for the Pi)
  - [ ] Silero VAD, DeepFilterNet3 weights
- [ ] Arduino libraries: **RadioLib**, **NimBLE-Arduino**, an Arduino-ESP32 3.x core
- [ ] Sarvam API key in `.env` (`SARVAM_API_KEY`), optional second cloud key
- [ ] Meshtastic firmware images for your board (plan B), and the Meshtastic web flasher open in a tab

---

## G. Budget summary

| Block | Without what you own | Notes |
| --- | --- | --- |
| A. Ear (Pi 5, PSU, display, SD, cooler, cables) | ₹18,000–26,000 | The SDR + dipole are already owned (≈₹4,000 value) |
| B. Link × 4 nodes | ₹7,000–11,000 | Heltec all-in-one boards are a similar price and save hours of wiring |
| C. Walkie-talkies (2–3) | ₹2,000–6,000 | |
| D. Tools | ₹2,500–8,000 | Skip anything you already have |
| E. Network | ₹2,500–5,000 | |
| **Total hackathon prototype** | **≈ ₹32,000–56,000** | |

The production cost per unit (it is much lower) is in `05-USE-CASES-AND-BUSINESS.md`.

---

## H. One-glance pre-purchase checklist (print this)

- [ ] LoRa modules say **868 MHz / 850–930 MHz** and **SX1262** (or SX1276 RFM95W 868)
- [ ] Antennas are **868 MHz** and the connector matches (**u.FL/IPEX1** or SMA) + pigtails
- [ ] ESP32-**C3** SuperMini × 5
- [ ] **Data** USB-C cables × 6 (test each one by flashing)
- [ ] Pi 5 **8 GB**, **27 W** official PSU, **micro**-HDMI cable, active cooler, 2 × A2 microSD
- [ ] 7" display + its cable (DSI ribbon or HDMI + USB touch)
- [ ] Breadboards × 5, jumpers M-M / M-F / F-F, pin headers, 100 µF + 100 nF caps
- [ ] Walkie-talkies: analog, 446 MHz, charged
- [ ] Soldering iron, solder, flux, wick, multimeter, cutters, strippers, heat-shrink
- [ ] Travel router, extension boards, power banks (always-on mode)
- [ ] Models downloaded, accounts and keys ready
