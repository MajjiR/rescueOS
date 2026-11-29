# RescueOS

Voice-first coordination for disaster rescue in India. Rescuers and trapped
residents speak; the command centre gets one live picture.

Built for the Scaler × Wispr Flow hackathon. This is the first prototype: the
loop **speak → read-back → confirm → shows on dashboard**, working end to end.

## Run it

```bash
npm install
npm run dev
```

- Command centre: http://localhost:3000
- Phone client (mobile web): http://localhost:3000/m

Press **Load demo** on the dashboard for 12 sample reports across 5 incidents.

### On a real phone

Browsers only allow the microphone on HTTPS, so for a phone on the same Wi-Fi:

```bash
npm run dev:https
```

Then open the `https://<your-computer-ip>:3000/m` address shown at the top of
the dashboard and accept the certificate warning. Use Chrome on Android or
Safari on iPhone. Without a microphone, the text box at the bottom of the phone
screen takes the same sentences.

## What works

**Phone (`/m`)**
- Hold one button and speak in Telugu, Hindi or English (mixed is fine).
- The app pulls out landmark, people count, needs, blocked lanes and urgency,
  reads them back, and sends only after a spoken or tapped *yes*.
- On *no*, only the wrong field changes: say "no, eight people", or tap a field.
- Reports are saved on the phone first and sync when the network returns.
- Rescue team view: hear a dispatch, reply received / on the way / reached / done
  by voice or button.

**Command centre (`/`)**
- Incident queue sorted P1 to P4, with every original report kept.
- Likely duplicates grouped under an incident; the officer confirms each merge.
- Live counters: critical survivors, medical, food, water, blocked and unchecked lanes.
- Schematic map of incidents, team positions and lane states.
- Dispatch a team to an incident and watch its status change.

## How it is built

One Next.js app holds the backend, the dashboard and the phone client.

| Path | What it is |
| --- | --- |
| `lib/extract.ts` | Rule-based extraction, keyword lists per language. Pure TypeScript, reusable from React Native. |
| `lib/phrases.ts` | Everything the app says, in three languages. |
| `lib/speech.ts` | Speech in and out. Uses the phone's built-in recognition; the seam for Wispr Flow is marked here. |
| `lib/store.ts` | In-memory state: reports, incidents, duplicates, dispatches, counters. |
| `lib/gazetteer.ts` | Demo landmarks and lanes (a made-up neighbourhood). |
| `app/api/*` | `GET /api/state`, `POST /api/reports`, `POST /api/action`. |
| `app/page.tsx` | Command-centre dashboard. |
| `app/m/page.tsx` | Phone client. |

`npm test` checks the extraction rules against the demo reports.

## Not built yet

- Wispr Flow speech-to-text (API access not confirmed; the fallback path is what runs today).
- The React Native app. The mobile web client stands in for it and shares its logic.
- Officer voice questions on the dashboard.
- A real map and GPS; the map is a schematic of the demo area.
- A database. State is in memory and clears when the server restarts.
- Opening the phone page with no network (it must already be loaded to work offline).
