# RescueOS demo video script

The hackathon limit is **3 minutes**. The script below adds up to 3:00 exactly,
so there is no slack: rehearse it with a stopwatch and cut words before you cut
steps.

The story: **a call for help becomes a dispatched team.** One real report is
spoken into a real phone, corrected by voice, seen by the officer and dispatched.
Then a labelled simulation shows the same code handling many reports at once.

## Read this before recording

Three facts about the code decide how the recording has to be set up.

1. **A report is pinned at the phone's GPS position when the phone has one.**
   If you start the Flash flood scenario (Vijayawada) and speak from somewhere
   else with location allowed, the pin lands where you really are, outside the
   zone on screen. So the live part of this script uses a zone drawn around your
   real location ("Create a rescue zone" → "Use my location"). The simulation
   part uses the built-in Flash flood scenario in a second operation.
2. **A zone you draw yourself has no script.** The simulation cannot be played
   inside it. That is why there are two operations in this video: yours (live)
   and Flash flood (simulation).
3. **Two reports within 150 metres are flagged as likely duplicates.** Both of
   your phones are in the same room. Before the resident step, close the first
   incident (tap **Done** on the responder phone, off camera), or the resident's
   request will appear under the first incident as a likely duplicate.

The spoken sentence still names "Kandrika" because the three example sentences
are taken from the scenario scripts, which the app is tested against. The app
shows that name as the place and uses your GPS for the pin.

## Setup checklist

Do all of this before pressing record.

- [ ] Laptop and phone are on the **same Wi-Fi**. Guest networks that block
      device-to-device traffic will not work.
- [ ] On the laptop run `npm install` once, then **`npm run dev:https`**.
      Browsers only allow the microphone and GPS on HTTPS.
- [ ] Open the command centre on the laptop at `https://localhost:3000` and
      **accept the certificate warning**.
- [ ] Optional: to use Sarvam AI voices and understanding, copy `.env.example`
      to `.env`, add the key and restart the server. The sidebar of the command
      centre and the line under the phone header say which mode is active. Say
      in the video which one you recorded with.
- [ ] Create the live operation: **Create a rescue zone** → type an area name →
      leave "Type of disaster" on Flash flood → **Use my location** → set the
      radius → **Create zone and start**. Note the 4-character join code.
- [ ] On the phone use **Chrome on Android** or **Safari on iPhone**. Open the
      phone address shown in the bar at the top of the operation
      (`https://<laptop address>:3000/m?code=XXXX`) and **accept the certificate
      warning** there too.
- [ ] **Allow microphone and location** when the phone asks. The bar on the
      phone must show "GPS on".
- [ ] Join as **Responder**. If the phone is inside the zone it offers
      "Active rescue in your area" and fills in the code.
- [ ] In "Choose your unit…" pick **SDRF Team**.
- [ ] Pick the language you will speak in at the top of the phone page.
- [ ] Phone volume up. Test one hold-to-speak and listen for the read-back.
- [ ] Second phone (or the same phone after **Leave**) ready for the resident
      step. A saved session for the same code is reused, so a phone that is
      already joined as a responder must press **Leave** first.
- [ ] State is in memory. Do not restart the server between setup and
      recording, or the operation and its code are gone.
- [ ] Screen recording running on the laptop; a camera or screen recording on
      the phone with its audio, so the read-back can be heard.

## The script

| Time | On screen | What is said |
| --- | --- | --- |
| 0:00–0:12 | Command centre start screen. | "In a flood, people who need help and the teams who can give it are all talking at once, in different languages. RescueOS turns every phone into a rescue walkie-talkie and gives the officer one live picture." |
| 0:12–0:25 | The live operation: map with the zone, join code at the top right. Cut to the phone: joined as Responder, unit SDRF Team, "GPS on". | "The officer has drawn a rescue zone and has a join code. This phone is inside the zone, so it was offered the rescue and joined as a responder." |
| 0:25–0:50 | Phone, **Hold** mode. Hold the button and speak the English sentence below. The fields appear and the phone reads them back aloud. | Speak: "Kandrika, two people trapped, one man unconscious and bleeding, need ambulance immediately, nunna road is flooded". Then let the phone talk. With the keyword rules it reads back: Place Kandrika; People 2 people, 1 critical; Needs rescue, medical help, ambulance; Blocked routes Nunna Road; Urgency critical; "Is this correct? Say yes or no." |
| 0:50–1:05 | Phone still in review. It is listening without a button press. | Speak: "no, eight people". The phone answers "Changed. People: 8 people, 1 critical. Is this correct? Say yes or no." Speak: "yes". The phone says "Report sent." Voice-over: "Only the number changed. Nothing is sent until I say yes." |
| 1:05–1:20 | Command centre. The incident card: P1, Kandrika, 8 people, 1 critical, needs, blocked route. Open "Original reports" to show the spoken words and the "corrected" line. Point at the P1 pin on the map. | "A second later the officer has it: priority one, eight people, one critical, what they need, which road is blocked, and the exact words that were said, pinned at the phone's position." |
| 1:20–1:40 | On the card choose **SDRF Team** in the unit list and press **Dispatch**. Cut to the phone: the task appears and is spoken. Hold the button and reply. Cut back: the unit's status changes. | "The officer dispatches a team." Let the phone speak the task ("New task. Go to Kandrika. ... Say received."). Speak: "on the way". Voice-over: "The team answers by voice, and the officer sees the status change." |
| 1:40–2:15 | Sidebar → **Scenario simulations** → Flash flood → **Play simulation**. Press **2×**. The "Simulation" tag is visible in the bar. Reports arrive in the queue and on the map. Scroll to the **Radar**. When "Likely duplicates (1)" appears under Singh Nagar, press **Merge**. Show the Units list as Food Van, NDRF Boat 1 and Ambulance 108 are dispatched. | "This part is a simulation, labelled on screen, at double speed. The voices are scripted; the extraction, grouping, priority and dispatch are the same code the phone just used. Reports arrive in Telugu, Hindi and English. Two reports from Singh Nagar are grouped as a likely duplicate and the officer confirms the merge. The radar shows who is active in the zone. Units are dispatched and report back." |
| 2:15–2:30 | Sidebar → **Operations** → click the live operation under "Running operations". In the "Rescue zone" bar under the map press **Draw polygon**, click four or five corners, press **Finish**. | "The officer can redraw the zone as any shape while the operation runs. Phones inside it are offered this rescue without needing the code." |
| 2:30–2:50 | Second phone: join as **I need help**. Tap **Trapped** (or hold and speak the Telugu sentence below). The phone shows that the request reached the command centre. Cut to the command centre: the new incident. | "A resident needs no training. One tap, or one sentence in their own language, and the request is on the officer's screen with a position. The resident sees when a unit is sent." |
| 2:50–3:00 | Command centre, live operation, whole screen. | "One real report, spoken, corrected and dispatched by voice. Speech runs on Sarvam AI, or on the phone's built-in recognition when there is no key. RescueOS: every phone becomes a rescue walkie-talkie with group intelligence." |

Adjust the last line to match the mode you actually recorded with.

### Notes on the steps

- **0:25, read-back.** The wording of the read-back above is what the keyword
  rules produce for this sentence (checked with `npm test -- --dump`). With a
  Sarvam key the model does the understanding, so the fields can differ
  slightly; rehearse and describe what your recording shows.
- **0:50, correction.** After the read-back the phone listens by itself for up
  to 7 seconds. If it misses you, hold the button and say it again, or tap the
  **People** field and say "eight".
- **1:20, voice reply.** The reply only counts as a status when the phone's unit
  has an unfinished task. "received", "on the way", "reached" and "done" all
  work; the four buttons under the task do the same.
- **1:40, simulation.** The Flash flood script lasts 76 seconds at 1×, so about
  38 seconds at 2×. The Singh Nagar duplicate arrives at 47 seconds of script
  time, about 24 seconds after you press 2×. The simulation only advances while
  the page is open.
- **2:30, resident.** Remember fact 3 above: close the first incident first.

## What must be recorded live, and what may be simulated

| Part | Live or simulated |
| --- | --- |
| Speaking a report into a real phone | **Live.** Real microphone, real phone. |
| Hearing the read-back | **Live.** The phone's audio must be audible in the video. |
| The spoken correction ("no, eight people") and the spoken "yes" | **Live.** |
| The report appearing on the command centre with its pin | **Live.** Same operation, same take if possible. |
| The officer dispatching and the unit replying by voice | **Live.** |
| Drawing the polygon zone | **Live.** |
| The resident "I need help" page | **Live.** |
| Many reports arriving, grouped duplicates, radar activity, scripted dispatches and status updates | **May be the simulation.** The "Simulation" tag must be visible on screen and the narration must say it is simulated. |

Do not present simulated reports as real calls. The scenario place names are real
localities; the events are invented.

## Three sentences to say

All three are lines from the Flash flood script in `lib/scenarios.ts`, and
`npm test` checks that the rules handle them. Set the phone's language to match
before speaking.

**English** (used at 0:25):

> Kandrika, two people trapped, one man unconscious and bleeding, need ambulance immediately, nunna road is flooded

The rules give: place Kandrika, 2 people, 1 critical, needs rescue, medical and
ambulance, Nunna Road blocked, priority P1.

**Hindi:**

> सिंह नगर में मेरी मां को बुखार है, दवा चाहिए, हम पांच लोग हैं

The rules give: place Singh Nagar, 5 people, needs medical and medicine,
priority P2.

**Telugu** (suits the resident step at 2:30):

> పాయకాపురంలో మా ఇంట్లోకి నీళ్లు వచ్చాయి, ముగ్గురు పిల్లలు ఉన్నారు, పడవ పంపండి

The rules give: place Payakapuram, 3 people, needs a boat, priority P2.

The README notes that real microphone input in Telugu and Hindi still needs
testing on phones. Rehearse the Hindi and Telugu sentences on the phone you will
record with. Every screen also has a text box that accepts the same sentences if
the microphone fails during a take.
