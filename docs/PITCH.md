# RescueOS pitch deck text

One section per slide. Text in square brackets that starts with "add" is a
placeholder for a number, a name or a source that the team must fill in. Nothing
in this deck is a measured result unless it says so. The full list of
placeholders is at the end.

The four topics the hackathon requires are labelled **Required topic 1** to
**Required topic 4**.

---

## Slide 1. RescueOS

**Every phone becomes a rescue walkie-talkie with group intelligence.**

- A voice-first coordination tool for disaster rescue in India.
- People speak in Telugu, Hindi or English. The officer sees one live picture
  and dispatches from it.
- A working prototype, built for the Scaler × Wispr Flow hackathon.

---

## Slide 2. The problem (Required topic 1: problem and solution)

- In a flood, cyclone or earthquake, the district administration runs a control
  room, and NDRF and SDRF teams, local volunteers and residents all report to it
  at once, by phone and radio, in different languages.
- The officer hears the same emergency several times from different callers and
  has to work out, while listening, which calls are the same place, which is most
  urgent, and which team is free.
- Responders have wet hands, gloves and no time. They cannot fill in a form.
- Residents who call a helpline such as 112 do not know whether anyone is coming.
- [add figure and source: how long it takes a district control room to turn a
  call into a dispatched team during a major flood]

---

## Slide 3. The solution (Required topic 1: problem and solution)

- **For the responder:** hold a button and speak. The phone pulls out the place,
  the number of people, the needs with quantities, blocked routes and urgency,
  reads it back, and sends it only after a spoken or tapped "yes".
- **For a correction:** say "no, eight people". Only the number changes.
- **For the officer:** every report arrives with a position, sorted P1 to P4.
  Reports from the same place name or within 150 metres are grouped as likely
  duplicates; the officer confirms each merge. Every original report is kept.
- **For dispatch:** the officer picks a free unit, best match first. The unit
  hears the task on its phone and replies "received", "on the way", "reached",
  "done" by voice.
- **For the resident:** one tap or one sentence, then a screen that shows which
  unit has been sent.

---

## Slide 4. How it works

- The officer draws a rescue zone on a map, a circle or a polygon, and gets a
  4-character code.
- A phone inside the zone is offered the rescue and joins with one tap. Anyone
  else joins with the code. Nothing is installed: it is a web page.
- Three ways to report: hold to speak, hands-free live listening, or tapping.
- Reports are saved on the phone first and sent when the network returns.
- The officer sees a queue, a map, a radar of who is active, counters, and
  totals of what is still needed.

---

## Slide 5. Who it is for (Required topic 2)

- **The officer at the command centre.** The district administration's control
  room during a disaster. One officer per operation in the prototype.
  [add figure and source: number of districts in India]
  [add figure and source: number of districts classed as flood-prone or cyclone-prone]
- **Professional responders.** NDRF and SDRF teams, fire services and ambulance
  crews, who report from the field and receive dispatches.
  [add figure and source: number of NDRF battalions]
  [add figure and source: number of NDRF personnel]
  [add figure and source: number of states with an SDRF, and their total strength]
- **Volunteers.** Local volunteers who are near the incident and can report what
  they see.
  [add figure and source: number of trained community disaster volunteers in India]
- **Residents who need help.** Anyone in the affected area with a phone and a
  browser.
  [add figure and source: number of people affected by floods and cyclones in India in a typical year]
- The buyer is the body that runs the control room, not the resident. Residents
  and volunteers use it without paying.

---

## Slide 6. What it depends on (Required topic 3)

RescueOS was built for a Wispr Flow hackathon, but **it does not call Wispr
Flow**. Speech runs on Sarvam AI, with the browser's built-in speech recognition
as the fallback.

| Part | Service | Fallback in the product today |
| --- | --- | --- |
| Speech to text | Sarvam AI `saaras:v4` | The browser's built-in speech recognition |
| Spoken read-back and dispatches (text to speech) | Sarvam AI `bulbul:v3` | The browser's built-in voices |
| Translation to English for the officer | Sarvam AI `mayura:v1` | None; the original text is shown |
| Understanding messages, commands, next steps and the report | OpenAI `gpt-6.2-sol` and `gpt-6.3-astra` | Keyword rules for Telugu, Hindi and English, in the product's own code |
| Map | OpenStreetMap tiles, no key | Pins still show on a plain background |

- The app starts and works with no keys at all. Two optional keys switch on
  Sarvam AI and OpenAI. They stay on the server.
- Hands-free live mode uses the browser's built-in recognition even when a key
  is set.
- Other building blocks: Next.js, React and Leaflet, all open source. The whole
  product runs as one container.

---

## Slide 7. If a dependency gets costly or stops working (Required topic 3)

- **Sarvam AI becomes expensive.** Every Sarvam feature has a switch-off path
  that already exists: remove the key and the product runs on built-in speech
  and keyword rules. Repeated spoken prompts are cached so the same sentence is
  not paid for twice.
  [add figure and source: Sarvam AI price for speech to text, text to speech, translation and chat]
  [add figure: expected Sarvam cost per operation, from a measured test run]
- **Sarvam AI is down or slow.** Understanding falls back to the keyword rules
  for that sentence, and the model is never allowed to rank a case lower than
  the rules would. A failed voice request falls back to the phone's own voice.
  A failed speech-to-text request is not yet retried on the phone's own
  recognition; the speaker repeats or types. That is on the list to fix.
- **The browser's built-in recognition is weak for a language.** It is the
  fallback, not the main path. Typing and tapping work on every screen.
- **OpenStreetMap tiles do not load.** Markers still show. For real use the
  tiles should come from a server we run or pay for, because the public tile
  server is not meant for heavy use.
  [add source: OpenStreetMap tile usage policy]
- **The network drops.** Reports are stored on the phone and sent later, and
  the keyword rules run on the phone itself.

---

## Slide 8. What is built today

- Command centre: zones (circle and polygon), incident queue P1 to P4, duplicate
  grouping with officer confirmation, map, radar, counters, dispatch, channel.
- Phone page for responders, volunteers and residents, in three languages, with
  read-back, spoken correction, hands-free mode, manual mode and an offline
  outbox.
- Five scenarios (cyclone, flash flood, earthquake, building fire, pandemic
  containment), each playable as a labelled simulation.
- Sarvam AI for speech, voice, translation and understanding, with the fallbacks
  listed on slide 6.

---

## Slide 9. What is not built or not proven

Taken from "Limits of this prototype" in the README.

- Speech has been exercised through the text box and by feeding Sarvam's own
  generated audio back into its recogniser. Real microphone input in Telugu and
  Hindi needs testing on phones.
- The walkie-talkie relays speech as text that other phones read aloud. It does
  not carry the speaker's own voice.
- State is in memory and clears when the server restarts. There is no database
  and no login.
- Place names in the scenarios are real localities; coordinates are approximate
  and the events are invented.
- The phone side is a web page. It must already be open to work without a
  network, and there is no React Native app yet.

---

## Slide 10. Launch plan (Required topic 4)

- **Step 1, prove it in the field.** Test real microphone input in Telugu and
  Hindi on ordinary phones, outdoors, with noise. Add storage that survives a
  restart, and logins.
- **Step 2, a mock drill.** Run RescueOS alongside the existing process in one
  disaster mock drill with one district control room, and compare.
  [add name: the district or agency for the first drill]
  [add name and role: the contact person there]
  [add date: target date for the first drill]
- **Step 3, one real season.** Stay with that district through one monsoon or
  cyclone season as a second screen in the control room, not a replacement.
- **Step 4, grow by state.** Work with a state disaster management authority so
  that use can spread across its districts, adding that state's languages one at
  a time; the phrase and keyword files are separate from the rest of the code.
  [add name: the state authority to approach first]
  [add list: the next three languages, with the reason for each]
  [add: pricing model and who pays]
- **Volunteers and residents** arrive through the operation itself: a link or a
  code shared by the control room. There is nothing to install.

---

## Slide 11. The ask

- **A drill partner.** One district control room or one response unit willing
  to try RescueOS in a mock drill.
  [add name: who we are asking]
- **Field testers.** Telugu and Hindi speakers to test real microphone input on
  their own phones.
- **Support to finish the base.** Storage, logins and a native phone app.
  [add figure: amount of money or credits asked for, and what it pays for]
- [add: team names, roles and contact details]

Every phone becomes a rescue walkie-talkie with group intelligence.

---

## Placeholders to fill in

Slide 2
- [add figure and source: how long it takes a district control room to turn a call into a dispatched team during a major flood]

Slide 5
- [add figure and source: number of districts in India]
- [add figure and source: number of districts classed as flood-prone or cyclone-prone]
- [add figure and source: number of NDRF battalions]
- [add figure and source: number of NDRF personnel]
- [add figure and source: number of states with an SDRF, and their total strength]
- [add figure and source: number of trained community disaster volunteers in India]
- [add figure and source: number of people affected by floods and cyclones in India in a typical year]

Slide 7
- [add figure and source: Sarvam AI price for speech to text, text to speech, translation and chat]
- [add figure: expected Sarvam cost per operation, from a measured test run]
- [add source: OpenStreetMap tile usage policy]

Slide 10
- [add name: the district or agency for the first drill]
- [add name and role: the contact person there]
- [add date: target date for the first drill]
- [add name: the state authority to approach first]
- [add list: the next three languages, with the reason for each]
- [add: pricing model and who pays]

Slide 11
- [add name: who we are asking]
- [add figure: amount of money or credits asked for, and what it pays for]
- [add: team names, roles and contact details]

Statements in this deck that are general descriptions and not measured facts,
which the team should be ready to back up if asked: that callers report the same
emergency more than once; that responders cannot fill in forms in the field;
that residents who call a helpline do not know whether help is coming; that the
public OpenStreetMap tile server is not meant for heavy use.
