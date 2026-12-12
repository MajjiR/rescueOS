# Benchmarks

Goal: one honest table per question a judge will ask. "Does it understand noisy radio?", "Does it work offline?", "How fast?", "How far does LoRa reach?"

## 1. Datasets (build at T+14–16)

| Set | How | Size |
| --- | --- | --- |
| **R-real** | Read the scenario scripts (`lib/scenarios.ts`) + 20 domain lines (oil rig, mining, police) **over the real walkies**, captured by the SDR. Speakers: everyone on the team, in kn/te/hi/en/ta. Write down the exact reference text. | 20 lines × 5 languages = 100 clips |
| **R-synth** | Clean speech (team recordings or Sarvam TTS) → a radio simulator: band-pass 300–3400 Hz, NFM noise at SNR 20/10/5/0 dB, clipping, a squelch tail, a CTCSS tone | 100 lines × 4 SNR levels |
| **I-gold** | Each line labelled with the expected `Intel` (kind, priority, location, people, hazards, assignee) | same 100 lines |

Keep `bench/manifest.csv`: `file, lang, reference_text, snr, gold_json`.

## 2. What to measure

| # | Benchmark | Metric | Compare |
| --- | --- | --- | --- |
| B1 | Audio cleanup | WER/CER of the same STT **before vs after cleanup**; SNR estimate; DNSMOS (optional) | raw · band-pass only · + RNNoise · + DeepFilterNet |
| B2 | STT accuracy | **WER** (en, hi), **CER** (kn, te, ta: better for agglutinative scripts) via `jiwer` | Sarvam cloud · faster-whisper small/medium · IndicConformer · whisper.cpp on the Pi |
| B3 | STT speed | real-time factor (processing time / audio length), p50/p95 ms | laptop CPU · laptop GPU/Apple · Pi 5 · cloud (with network) |
| B4 | Understanding | field-level F1 (location, people, hazards, assignee), **priority accuracy**, **P1 recall** (missing a P1 is the costly error) | rules · local 1.7B · local 4B · cloud |
| B5 | End-to-end latency | squelch close → task on the dashboard, p50/p95 | online vs offline |
| B6 | Translation | chrF / BLEU against the reference English, plus a 1–5 human adequacy score on 20 lines | IndicTrans2 · Sarvam |
| B7 | LoRa link | packet delivery ratio (PDR), RSSI/SNR vs distance; latency per hop; airtime per SF | SF7 / SF9 / SF11; 0, 1, 2 hops |
| B8 | Power | node current idle/RX/TX (USB power meter) → hours on a 5,000 mAh bank; Pi watts under load | |
| B9 | Robustness | 2 channels keyed at the same time; SDR unplugged/replugged; internet cut mid-stream | pass/fail |

## 3. Harness

```
bench/
  manifest.csv
  make_synth.py      # radio-channel simulator for R-synth
  run_stt.py         # --engine sarvam|whisper-small|indicconformer|whispercpp --clean on|off
  run_intel.py       # --engine rules|ollama:qwen3:1.7b|ollama:qwen3:4b|sarvam
  run_latency.py     # plays clips through the live pipeline, timestamps from clip close → ingest
  lora_logger.py     # reads the gateway serial log → PDR/RSSI CSV
  results/*.json     # {benchmark, engine, lang, metric, value, n, device, date}
```
`npm run bench:page` (or `/bench` in the console) renders the JSON as tables + simple bar charts.

## 4. Results slide template (fill with real numbers; never invent them)

| | Raw radio | Cleaned |
| --- | --- | --- |
| WER/CER, Sarvam (avg) | … | … |
| WER/CER, local Whisper/Indic (avg) | … | … |

| Tier | P1 recall | Priority acc. | p50 latency |
| --- | --- | --- | --- |
| Rules | … | … | … |
| Local LLM (laptop) | … | … | … |
| Cloud LLM | … | … | … |

| LoRa | 0 hops | 1 hop | 2 hops |
| --- | --- | --- | --- |
| PDR at … m | … | … | … |
| Latency | … | … | … |

## 5. LoRa range test protocol
1. Gateway at a fixed spot (window, 1st floor). The mobile node sends a numbered packet every 5 s with its GPS position (from the phone over BLE).
2. Walk outward; log the received count, RSSI, SNR. Repeat at SF7, SF9, SF11.
3. Put a relay node at the edge of coverage; walk further and show packets arriving with `hops = 1`.
4. Plot PDR vs distance. Note the environment (urban, line of sight or not).
