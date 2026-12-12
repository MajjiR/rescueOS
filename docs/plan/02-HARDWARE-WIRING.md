# Hardware: wiring, antennas, assembly, bring-up

> ⚠️ **Rule 1: never transmit LoRa without an antenna connected.** The SX1262 power
> amplifier can be damaged. Connect the antenna first, then power.
>
> ⚠️ **Rule 2: the LoRa module is 3.3 V only.** Never connect its VCC to 5 V.

---

## 1. RescueOS Link node: ESP32-C3 SuperMini + SX1262

### 1.1 ESP32-C3 SuperMini pins we use

```
             USB-C (power + data)
          ┌───────[=====]───────┐
     5V   │●                   ●│ GPIO5   ← MISO
     GND  │●                   ●│ GPIO6   ← MOSI
     3V3  │●                   ●│ GPIO7   ← NSS (chip select)
 GPIO4  → │●  SCK              ●│ GPIO8   (on-board LED, strapping: leave free)
 GPIO3  → │●  BUSY             ●│ GPIO9   (BOOT button, strapping: leave free)
 GPIO2    │●  (strapping: free)●│ GPIO10  → NRST
 GPIO1  → │●  DIO1             ●│ GPIO20  → RXEN (Ebyte E22 only)
 GPIO0    │●  battery ADC (opt)●│ GPIO21  (spare / UART TX)
          └─────────────────────┘
   Pin order varies between clones. Wire by the silk-screen labels, not by position.
```

Why these pins:
- GPIO **2, 8, 9** are strapping pins (they set the boot mode). Something pulling them the wrong way at power-up stops the board booting, so we keep them free. GPIO8 already has the on-board LED and GPIO9 the BOOT button, which we reuse as status LED and SOS button *after* boot.
- USB uses GPIO18/19 internally (not on the header), so serial over USB-C keeps working.
- GPIO 0–4 are the ADC pins; GPIO0 is left for battery voltage.

### 1.2 Pin map: SX1262 module ↔ ESP32-C3

| SX1262 module pin | → ESP32-C3 SuperMini | Notes |
| --- | --- | --- |
| VCC / 3V3 | **3V3** | Add **100 µF + 100 nF** between VCC and GND right at the module |
| GND | **GND** | Use 2 GND wires if the module has 2 GND pins |
| SCK | **GPIO4** | SPI clock |
| MISO | **GPIO5** | |
| MOSI | **GPIO6** | |
| NSS / CS | **GPIO7** | Optional 10 kΩ pull-up to 3V3 |
| NRST / RESET | **GPIO10** | |
| BUSY | **GPIO3** | SX126x only (an SX1276 has no BUSY) |
| DIO1 | **GPIO1** | The interrupt line (TX done / RX done / CAD done) |
| RXEN | **GPIO20** | **Only for Ebyte E22** (it has an external RF switch) |
| TXEN | **wire to the module's own DIO2 pin** | **Only for Ebyte E22.** Firmware calls `setDio2AsRfSwitch(true)` |
| ANT (u.FL / pad) | **868 MHz antenna** | Via a u.FL → SMA pigtail |

**Waveshare Core1262-868M / Heltec HT-CT62:** there are no RXEN/TXEN wires; the module switches its antenna itself. Skip those two rows.

**Alternative: RFM95W / SX1276 (868 MHz):** SCK 4, MISO 5, MOSI 6, NSS 7, RESET 10, **DIO0 → GPIO1**, DIO1 → GPIO3 (optional), 3V3, GND. In firmware use `SX1276` instead of `SX1262`.

### 1.3 Breadboard layout (one node)

```
 Breadboard (half-size)        row:  1    5    10   15   20   25   30
                                    ┌──────────────────────────────────┐
  + rail (3V3)  ────────────────────┤ +  +  +  +  +  +  +  +  +  +  +  │
  − rail (GND)  ────────────────────┤ −  −  −  −  −  −  −  −  −  −  −  │
                                    │                                  │
                                    │  [ ESP32-C3 SuperMini ]          │  straddles the centre gap,
                                    │   rows 3–10, USB-C facing out    │  USB-C hangs off the edge
                                    │                                  │
                                    │            [ SX1262 module ]     │  rows 18–26
                                    │             antenna → off edge   │
                                    │   C1 100µF  C2 100nF across      │  next to the module VCC
                                    │   module VCC↔GND                 │
  − rail (GND)  ────────────────────┤ −  −  −  −  −  −  −  −  −  −  −  │
  + rail (3V3)  ────────────────────┤ +  +  +  +  +  +  +  +  +  +  +  │
                                    └──────────────────────────────────┘
   Jumpers: 3V3 → + rail, GND → − rail, module VCC/GND from the rails,
            then the 7 signal wires (SCK, MISO, MOSI, NSS, NRST, BUSY, DIO1)
            [+ RXEN, and DIO2↔TXEN on E22].  Keep the SPI wires short (<10 cm).
```

Electrolytic capacitor: the **long leg (+)** goes to 3V3, the stripe side (−) to GND.

### 1.4 Wiring as a diagram (Mermaid; renders on GitHub)

```mermaid
flowchart LR
  subgraph ESP["ESP32-C3 SuperMini"]
    E3V3[3V3]; EGND[GND]; G4[GPIO4]; G5[GPIO5]; G6[GPIO6]; G7[GPIO7]
    G10[GPIO10]; G3[GPIO3]; G1[GPIO1]; G20[GPIO20]; USB[USB-C 5V]
  end
  subgraph LORA["SX1262 868 MHz module"]
    LVCC[VCC]; LGND[GND]; SCK; MISO; MOSI; NSS; NRST; BUSY; DIO1; RXEN; TXEN; DIO2; ANT
  end
  PWR[USB-C power bank / charger / Pi USB] --> USB
  E3V3 --> LVCC
  EGND --> LGND
  G4 --> SCK
  MISO --> G5
  G6 --> MOSI
  G7 --> NSS
  G10 --> NRST
  BUSY --> G3
  DIO1 --> G1
  G20 -. E22 only .-> RXEN
  DIO2 -. E22 only .-> TXEN
  ANT --> A[868 MHz antenna]
```

The SDK will ship the same wiring as **WireViz YAML** (`hardware/link-node.wireviz.yml`) → an SVG harness diagram + a BOM, so it stays in sync with the docs.

### 1.5 Optional battery version

```
 18650 cell ──► TP4056 (USB-C, with DW01 protection) ──OUT+──► slide switch ──► SuperMini 5V pin
                                                     └OUT−──────────────────────► SuperMini GND
 Battery sense (optional):  OUT+ ──[100 kΩ]──┬──[100 kΩ]── GND
                                             └──► GPIO0 (reads half the battery voltage)
```
- A full cell is 4.2 V; the SuperMini's 3.3 V LDO runs from the 5V pin down to ~3.5 V. Below that, use an HT7333 LDO or a buck-boost.
- **Do not** plug USB into the SuperMini and run from the battery at the same time unless the board has a diode on 5V (many clones don't). Charge through the TP4056's USB-C instead.

### 1.6 Antenna lengths (LoRa)

- A ready-made 868 MHz antenna is best (3 dBi rubber duck).
- Emergency wire antenna: a **quarter-wave whip of 82–86 mm** of solid wire soldered to the ANT pad (λ at 866 MHz ≈ 346 mm; λ/4 ≈ 86 mm, trimmed slightly shorter for the velocity factor). Keep it straight and vertical.
- All nodes' antennas **vertical** (same polarisation). Height matters more than power: a node at a window or on a pole beats +6 dB.

### 1.7 Gateway node
Identical hardware. Plug it into the Pi (or laptop) by USB-C; it shows up as `/dev/ttyACM0` and is both the power supply and the serial link. Put this node near a window.

---

## 2. RescueOS Ear: Raspberry Pi 5 + RTL-SDR V3

### 2.1 Connections

```
                     ┌───────────── Raspberry Pi 5 (8 GB) ─────────────┐
 27 W USB-C PSU ───► │ USB-C power                                      │
 7" display ───────► │ DSI connector (Touch Display 2)                  │
   (or micro-HDMI 0 + USB for touch, for an HDMI display)              │
 Ethernet ─────────► │ RJ45 (to the travel router)                      │
                     │ USB 3 (blue) ── 1–2 m USB extension ──► RTL-SDR V3 ── SMA ── 3 m RG174 ── dipole (vertical)
                     │ USB 2 ─────────────────────────────────► Link gateway node (/dev/ttyACM0)
                     │ USB 2 ─────────────────────────────────► keyboard (setup only)
                     │ Active cooler on the fan header                  │
                     └──────────────────────────────────────────────────┘
```

Why the USB extension: the Pi, its PSU and the display all leak RF noise. 1–2 m of distance and the 3 m coax lift the antenna away from it and noticeably reduce the noise floor. The dongle also gets hot; give it air.

### 2.2 Dipole set-up for walkie-talkies

Walkies use **vertical polarisation**, so mount the dipole **vertically** (one element up, one down) on the tripod or suction mount, as high as practical (on top of a shelf beats on a desk).

| Band | Frequency | Each element length (λ/4 × 0.95) | Kit element to use |
| --- | --- | --- | --- |
| India license-free PMR | 446.0–446.2 MHz | **≈ 16 cm** | Short elements, or telescopic collapsed to 16 cm |
| UHF commercial | 400–470 MHz | 15–18 cm | Telescopic |
| VHF commercial / marine | 136–174 MHz | 41–52 cm (e.g. 47 cm for 150 MHz) | Telescopic, extended |
| FM broadcast (test only) | 98 MHz | ~73 cm | Telescopic, fully extended |

Formula: element length (m) ≈ 0.95 × 300 / f(MHz) / 4.

### 2.3 Pi software bring-up

```bash
sudo apt update && sudo apt full-upgrade -y
```
```bash
sudo apt install -y rtl-sdr librtlsdr-dev sox ffmpeg git cmake build-essential libconfig++-dev libmp3lame-dev libshout3-dev libfftw3-dev python3-venv
```
```bash
echo 'blacklist dvb_usb_rtl28xxu' | sudo tee /etc/modprobe.d/blacklist-rtl.conf && sudo reboot
```
```bash
rtl_test -t
```
You should see `Found Rafael Micro R820T tuner`. Then build RTLSDR-Airband with NFM enabled (`cmake -DNFM=ON -DPLATFORM=native ..`) and use the config in `03-TECH-SPEC.md` §2.

Also enable SPI/serial permissions: `sudo usermod -aG dialout,plugdev $USER`, then log out and in.

### 2.4 Stretch: radio TX gateway (cross-language relay)

```
 Pi USB sound card OUT ──[10 kΩ]──┬──[1 kΩ]── GND      (attenuator: line level → mic level)
                                  └──► walkie MIC pin (Kenwood K-plug, 2.5 mm)
 Pi GPIO17 ──[1 kΩ]──► PC817 LED+ ; LED− → GND
 PC817 transistor: collector/emitter across the walkie's PTT ↔ GND pins
```
Only transmit on a channel you are licensed for (or license-free 446 MHz at the radio's normal power). Check the walkie's K-plug pin-out for your model before soldering.

---

## 3. Assembly order and bring-up tests (do them in this order)

### Link nodes
1. **Visual + multimeter** before power: no short between 3V3 and GND (continuity beeper silent).
2. **ESP32-C3 alone**: flash the "blink + serial hello" sketch over USB-C. If the port doesn't appear: try another cable (charge-only cables!), hold **BOOT** while plugging in, and check `ARDUINO_USB_CDC_ON_BOOT=1`.
3. **Add the LoRa module + antenna.** Flash the RadioLib `SX126x_Receive_Interrupt` example with our pin map. `begin()` must return `0` (`RADIOLIB_ERR_NONE`).
   - Error `-2` (chip not found): check SPI wiring, NSS, and that BUSY goes low; check 3V3 at the module.
   - Error `-707`/TCXO errors: set the TCXO voltage (E22: 1.8 V; modules without TCXO: 0).
4. **Two-node ping-pong** at 1 m, then 10 m, then through 2 walls. Note RSSI/SNR.
5. **Three-node relay test**: put node 3 out of node 1's range (or drop node 1's TX power to 2 dBm and put a metal box over it) and confirm messages arrive with `hops = 1`.
6. **Label** each node (N1, N2, N3, N4 + "GW") and write down its node ID (from the MAC).

### Ear
1. Flash the SD card, boot, SSH in, update.
2. `rtl_test -t` → tuner found.
3. FM broadcast test with `rtl_fm` → clean audio.
4. Key the walkie 3 m away on channel 1 → `rtl_fm -f 446.00625M -M fm -s 12.5k -l 50 -g 25 | play ...` → clear voice. Tune the gain.
5. Start Airband with all 16 channels → key two radios on two channels → two WAV files appear.
6. Run the edge pipeline → a transcript appears on the dashboard.
7. Unplug the internet → the local tier takes over.

---

## 4. PMR channel table (India license-free 446 MHz, 12.5 kHz spacing)

| Ch | MHz | Ch | MHz |
| --- | --- | --- | --- |
| 1 | 446.00625 | 9 | 446.10625 |
| 2 | 446.01875 | 10 | 446.11875 |
| 3 | 446.03125 | 11 | 446.13125 |
| 4 | 446.04375 | 12 | 446.14375 |
| 5 | 446.05625 | 13 | 446.15625 |
| 6 | 446.06875 | 14 | 446.16875 |
| 7 | 446.08125 | 15 | 446.18125 |
| 8 | 446.09375 | 16 | 446.19375 |

Many cheap radios only use channels 1–8 or label them differently; key each radio and watch a waterfall (SDR++ / GQRX on the laptop) to see where each channel really is.
