# Use cases, commercial feasibility, pricing

> Market numbers here are planning estimates to be checked before they go on a slide.
> Mark anything unverified as an estimate in the pitch.

## 1. The insight

Two-way radio is still the backbone wherever work is loud, remote, dangerous or
off-network. Radio traffic is **ephemeral**: unless a fleet is on an expensive digital
system with a recording server, nothing said is logged, searchable or summarised.
RescueOS turns *existing* analog radio traffic into structured, searchable,
multilingual intelligence **without replacing a single radio**.

## 2. Use cases (ranked by fit for a first customer)

| # | Industry | What they say on radio | What the dashboard gives them | Why they'd pay |
| --- | --- | --- | --- | --- |
| 1 | **Disaster response / NDRF / SDRF / fire services** | Locations, casualties, needs, blocked roads | Live incident map, triage P1–P4, resource totals, dispatch | Lives; post-event audit; works with no network (LoRa) |
| 2 | **Police: inter-state / multi-agency events** | Kannada + Telugu + Hindi officers on one net (Kumbh, elections, VIP visits, border districts, cricket matches) | **Auto-translation to a common language**, per-unit status, incident log, escalation | Interop without new radios; a searchable log for inquiries |
| 3 | **Oil & gas rigs, refineries** | Gas readings, permits to work, lifts, man-down, H2S | Permit/task tracker, hazard alarms on keywords, shift handover summary | Safety compliance, incident investigation (needs an ATEX/IECEx certified enclosure for hazardous zones) |
| 4 | **Mining (open-cast and underground)** | Blasting, haul-road status, breakdowns, roof conditions | Equipment downtime log, blast clearance checklist, escalation | Downtime costs lakhs per hour; DGMS safety audits |
| 5 | **Construction sites / infrastructure (metro, highways)** | Crane lifts, concrete pours, material arrivals | Daily work log from radio, delays, safety near-misses | Auto-generated daily progress reports |
| 6 | **Ports, airports ground handling, logistics yards** | Berth/stand changes, equipment requests | Turnaround tracker, delay reasons | Delay cost per minute |
| 7 | **Large events, stadiums, malls, campuses security** | Crowd, lost child, medical, fights | Incident triage, a heatmap by zone, response time | Liability, response-time SLAs |
| 8 | **Hospitals (porters, security, facilities)** | Code alerts, bed moves, maintenance | Task routing and closure times | Efficiency |
| 9 | **Manufacturing plants & warehouses** | Line stops, maintenance calls, forklift traffic | Maintenance tickets from speech, MTTR metrics | OEE improvement |
| 10 | **Railways track/maintenance gangs, power utilities line crews** | Block requests, fault locations | Work-permit log, safety confirmation trail | Safety (line clear / block confirmations) |
| 11 | **Film sets, hospitality, resorts, ski/trek patrols, fishing fleets (VHF marine)** | Coordination, distress | Coordination log, distress alerts | Niche, but cheap to serve with packs |

**LoRa Link adds:** no-network zones (mines, forests, floods, villages after a cyclone), worker SOS beacons, low-cost text messaging between teams, and sensor telemetry (gas sensors, water level) on the same mesh.

### Police interop demo (headline use case)
Karnataka Police (Kannada) and Andhra/Telangana Police (Telugu) jointly cover an event.
Each force keeps its own radios. The Ear box listens to both nets (or one shared
net) and shows every transmission in the original language + English + the other
force's language on each control room's screen. Stretch: the box re-speaks the
translation on a liaison channel (the TX gateway). Each force picks its own
language in the UI. The pack: `packs/police-interop.json` (entities: unit call
signs, vehicle numbers, locations, suspects' descriptions; P1 keywords: weapon,
injured, stampede, fire).

## 3. Cost to build

### 3.1 Hackathon prototype (from `01-SHOPPING-LIST.md`)
Ear ≈ ₹18–26k (+ the SDR you own) · 4 Link nodes ≈ ₹7–11k · total with tools and radios ≈ ₹32–56k.

### 3.2 Production unit estimate (at ~1,000 units, rough)

**RescueOS Ear (custom carrier board)**

| Item | ≈ ₹ |
| --- | --- |
| Compute: Raspberry Pi CM5 4–8 GB (or an RK3588 module with an NPU for local AI) | 6,000–10,000 |
| On-board SDR: RTL2832U + R828D/R860 tuner + TCXO + SAW filter + LNA | 900–1,500 |
| Carrier PCB (4-layer) + assembly, power, RTC, USB, Ethernet | 1,500–2,500 |
| 7" industrial display (sunlight-readable adds cost) | 3,000–6,000 |
| Enclosure IP65 (aluminium), antenna, connectors, cables | 1,500–3,000 |
| LoRa gateway on board (SX1262) | 400–700 |
| Optional 4G modem | 1,500–2,500 |
| Certification amortised (WPC/ETA, BIS, EMC), testing, packaging | 1,000–2,000 |
| **Total BOM + build** | **≈ ₹15,000–28,000** |

Hazardous-area (ATEX/IECEx Zone 1/2) versions for rigs and mines cost much more to certify (lakhs per design, months); start with safe-area control rooms and install the box *outside* the hazardous zone, since radio reaches it anyway.

**RescueOS Link node (custom PCB):** ESP32-C3 ₹150 + SX1262 ₹350–500 + PCB/assembly ₹150 + antenna ₹100 + battery/charger ₹250 + enclosure ₹150 ≈ **₹1,100–1,500**.

### 3.3 Pricing (proposal)

| Offer | Price | Margin logic |
| --- | --- | --- |
| **Ear box** (hardware) | ₹49,000–75,000 one-time per site (or ₹0 on a 3-year subscription) | ~2.5–3× BOM, normal for industrial hardware |
| **Site subscription** | ₹4,000–8,000 / month per site: dashboard, cloud STT/LLM, storage, summaries, updates | Cloud cost per site ≈ ₹500–2,000/month at typical radio volumes (estimate; benchmark the minutes of speech per day) |
| **Per-channel add-on** beyond 16 channels / a second band | ₹1,000 / month | |
| **Link nodes** | ₹3,000–4,000 each; packs of 10 for disaster teams | |
| **Enterprise / government** | Per-district or per-control-room licence, on-prem (no cloud), integration with CAD/ERP/SCADA, SLA | ₹5–25 lakh / year deals |
| **SDK / developer** | Free open-source core (mesh, packs); paid hosted console and premium packs | Ecosystem + inbound leads |
| **CSR / disaster preparedness** | Companies fund kits for district disaster authorities | Funding route for public-sector pilots |

Unit economics example (one oil site): ₹60k hardware + ₹6k × 36 months = ₹2.76 lakh contract over 3 years; COGS ≈ ₹25k hardware + ₹1.5k × 36 cloud ≈ ₹79k → ~70% gross margin.

### 3.4 Go-to-market
1. **Pilot 1:** a state disaster response force or a city fire service (rescue pack, free pilot, case study).
2. **Pilot 2:** one industrial site (mine or construction major) with a safety head as the champion.
3. **Channel partners:** radio dealers (they already sell Motorola/Kenwood/Hytera to these customers) earn a margin for adding the Ear box to every fleet sale.
4. **Government:** GeM listing; the police modernisation and disaster-preparedness budgets.

## 4. Competition and positioning (verify before the pitch)

| Player | What they do | Our difference |
| --- | --- | --- |
| Big radio OEMs (Motorola Solutions, Hytera, Kenwood …) | Digital radio systems, recording, and AI assistants on their own premium platforms | Works with **any existing analog fleet**, ~10–50× cheaper, Indian languages, offline |
| Push-to-talk over cellular apps (e.g. Zello and similar) | Transcription on phones over LTE | Needs network and new devices; we keep the radios workers already trust and add LoRa for zero network |
| Hobby scanners / trunk-recorder setups | Record and stream radio | No understanding, no tasks, no multilingual intelligence, not a product |
| Meshtastic / goTenna-style mesh devices | Off-grid text mesh | We combine the mesh with the radio intelligence and an industry dashboard |

## 5. Legal and compliance (get a lawyer's review before selling)

- **Only the customer's own channels.** The product records a fleet's own radio traffic on frequencies that the customer is licensed for (or license-free 446 MHz). Intercepting other people's communications is restricted in India (Indian Telegraph Act 1885, Indian Wireless Telegraphy Act 1933 and their successor rules). Ship a channel allow-list locked to the customer's licence, and an audit log.
- **Worker privacy:** the Digital Personal Data Protection Act 2023. Notice to workers that radio traffic is recorded (like CCTV signage), retention limits, access control, data stays on-prem by default.
- **Equipment approval:** WPC ETA for the LoRa radio (865–867 MHz, within the permitted power), BIS/EMC for the box.
- **Safety claims:** position it as a decision-support tool; humans make dispatch decisions (the existing design already keeps the officer confirming merges and dispatches).

## 6. Pitch numbers to collect during the hackathon
- WER before/after cleanup (B1), P1 recall (B4), end-to-end latency online/offline (B5), LoRa range and hops (B7), power (B8).
- BOM of the actual prototype (receipts) vs the production estimate.
- One quote from a real user (a radio dealer, a security supervisor, an NDRF/fire contact) if you can get one by phone during the 24 h.
