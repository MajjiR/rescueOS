# Install VoiceLink OS

There are two programs:

| Program | What it does | Where it runs |
| --- | --- | --- |
| **Command centre** | The dashboard, the AI and the API | Any computer or server with Docker or Node.js 22 |
| **Radio listener** | Hears the walkie-talkies through a USB dongle and sends the words to the command centre | A computer near the radios, with Python 3.11 or newer |

You can try the command centre without the listener, a dongle or any key.

## 1. Start the command centre

### With Docker

```bash
git clone https://github.com/MajjiR/voicelink-os.git
cd voicelink-os
docker compose up --build
```

### With Node.js

```bash
git clone https://github.com/MajjiR/voicelink-os.git
cd voicelink-os
npm ci
npm run dev
```

For a server, use `npm run build` and then `npm start`.

### Open it

| Page | Address |
| --- | --- |
| Command centre | http://localhost:3000/rescue |
| Guided demo | http://localhost:3000/demo |
| Phone page | http://localhost:3000/m |
| Website | http://localhost:3000 |

**Check it works:** open the command centre and press **Play simulation** on any template. Messages
appear at the top and turn into tasks.

![The templates](screenshots/templates.jpg)

## 2. Add the AI keys

Copy `.env.example` to `.env`, fill in the two keys and start the app again.

| Setting | What it is for | Without it |
| --- | --- | --- |
| `OPENAI_API_KEY` | Understands messages, carries out commands, plans the dashboard, writes the report | Keyword rules |
| `SARVAM_API_KEY` | Speech to text, spoken replies, translation to English | The browser's own speech, and no translation |

The keys stay on the server. `.env` is ignored by Git; never commit it.

**Check it works:** http://localhost:3000/api/voice answers `{"sarvam":true,"openai":true}`.

## 3. Connect the walkie-talkies

You need:

- an **RTL-SDR USB dongle** with its antenna
- the **walkie-talkies** your team already uses (analogue FM)

<img src="screenshots/hardware.jpg" width="420" alt="Walkie-talkie, antenna on a tripod, and the USB radio dongle">

The antenna screws into one end of the dongle, and the other end goes into a USB port. The
**[hardware guide](HARDWARE.md)** has the driver, the antenna length and the frequencies, step by step.

### Install the listener

In the same folder:

```bash
python -m venv .venv
.venv\Scripts\activate        # Linux and Mac: source .venv/bin/activate
pip install -e edge
python -m edge
```

It opens http://127.0.0.1:8730. Transcribing uses `SARVAM_API_KEY` from the same `.env` file. To
transcribe without internet, install with `pip install -e "edge[local]"` instead.

- **Windows:** the dongle needs the WinUSB driver. Install it once with [Zadig](https://zadig.akeo.ie).
- **Raspberry Pi and Debian:** run `sudo apt install librtlsdr0` first.
- Only one program can use the dongle. Close SDR++ and similar programs.

### Choose the channels

1. In the listener, open **Radio setup** and choose the preset for your handsets: Baofeng BF-888S,
   licence-free 446 MHz (PMR446) or FRS/GMRS.
2. Press talk on a handset. Its signal shows on the waterfall. Click it to add that channel.
3. Name each channel, for example "Medical" or "Gate A".

One dongle hears every channel inside a window of about 1.6 MHz at the same time. Channels further
apart need a second dongle or a different choice of channels.

### Connect it to an operation

1. In the command centre, press **Create a zone**, draw the area and start it. Note the four-character code.
2. In the listener, under **Radio setup**, enter the command centre's address and that code. Press **Connect**.
3. Talk on a radio. The words appear under **Live radio** in the command centre.

If the command centre cannot be reached, messages wait and are sent later.

[edge/README.md](../edge/README.md) has the listener's settings, its Python library and fixes for
common problems.

## 4. Phones (optional)

A phone can be used like a walkie-talkie: open `/m` and enter the code. Browsers allow the
microphone and GPS only over HTTPS, so on a local network start the app with:

```bash
npm run dev:https
```

Open the address on the phone and accept the certificate warning. This needs `openssl`.

## Telegram and Excel (optional)

**Excel:** open an operation and press **Export Excel**. It needs no setup. The file has four sheets:

| Sheet | One row for each |
| --- | --- |
| Tasks | Task: asked, first response and closed, the minutes between them, and an evaluation |
| Events | Thing that happened: asked, team sent, update, closed |
| Messages | Message: who, when, the words, and the English |
| Summary | Totals and the response targets behind the evaluation |

The first three are plain tables with ids, so they can be loaded into a database. `Task ID` links them.
Times are Indian time. An operation keeps its newest 300 messages.

**Telegram:** anyone who types `/start` in your bot gets a message when something urgent is said, a team
goes quiet, or a task is closed.

1. In Telegram, open [BotFather](https://t.me/BotFather), send `/newbot` and choose a name. It gives you a token.
2. Put it in `.env` as `TELEGRAM_BOT_TOKEN=` and restart the app. Keep the token secret.
3. Press **Connectors**, switch Telegram on, and share the link shown there.

Keep the app running and the operation's dashboard open: that is what watches for news. The bot answers
while one copy of the app uses its token. **Anyone who has the link can follow**, and messages quote what
was said on the radio, so switch it off when you are done.

## 5. Run it for real

- **Protect it.** The operation, radio and voice routes do not ask who is calling. Keep the app on a
  network you trust, or put your own login in front of it.
- **Set `AUTH_SECRET`** to a long random text. Sign-in and agent keys are signed with it. Without it a
  value that is public in the source code is used.
- **Keep the data.** Without a database, everything is lost when the app restarts. Set
  `DATABASE_URL`, or `DATABASE_HOST`, `DATABASE_USER`, `DATABASE_PASSWORD` and `DATABASE_NAME`, for
  Postgres. The tables are made on first use. The connection uses TLS with the AWS RDS certificates, so
  other hosts need a certificate that Node.js or that list trusts.
- **More than one copy** of the app needs the database.
- **Recordings are people's voices.** Tell your team they are recorded and transcribed. With cloud
  transcription the audio goes to Sarvam, and the words go to OpenAI.

### On Vercel

1. Import the repository. No build settings are needed.
2. Only the website and the guided demo are open to visitors. The demo runs in the visitor's browser
   and uses no keys.
3. Set `NEXT_PUBLIC_CONTACT_URL` to the form, page or `mailto:` link behind "Contact us", then deploy again.
4. To run the whole app there, set `VOICELINK_DEMO=0`, the two AI keys, `AUTH_SECRET` and the database.
   Read "Protect it" above first.

### All settings

| Setting | What it is for |
| --- | --- |
| `OPENAI_API_KEY`, `SARVAM_API_KEY` | See step 2 |
| `OPENAI_MODEL_QUICK`, `OPENAI_MODEL_DEEP` | Other models for messages, and for commands, plan and report |
| `AUTH_SECRET` | Signs sessions and agent keys |
| `DATABASE_URL`, or `DATABASE_HOST`, `_PORT`, `_USER`, `_PASSWORD`, `_NAME` | Postgres |
| `TELEGRAM_BOT_TOKEN` | The bot that sends alerts. See Telegram and Excel |
| `VOICELINK_DEMO` | `0` opens the whole app on Vercel; `1` shows only the website and demo anywhere |
| `NEXT_PUBLIC_CONTACT_URL` | Where "Contact us" goes |
| `NEXT_PUBLIC_DEMO_VIDEO_URL` | A video to embed on the website |
| `SES_FROM`, `SES_REGION` | Sends sign-in codes through AWS SES. Needed for agent keys |
| `FO_MCP_URL`, `FO_MCP_TOKEN`, `FO_DEMO_HOSPITAL` | Approved phone calls to one agreed line |
| `AUDIO_SERVICE_URL` | The optional audio cleaner in `services/audio` |
| `ELEVENLABS_API_KEY` | The voices on the website |
| `DODO_API_KEY`, `DODO_PRODUCT_ID`, `DODO_ENV` | Payments. The website does not use them now |

Docker Compose passes on only `SARVAM_API_KEY`, `OPENAI_API_KEY` and `TELEGRAM_BOT_TOKEN`. Add any other setting you need,
such as `AUTH_SECRET` or the database, under `environment` in `docker-compose.yml`.

## If something is wrong

| You see | Try |
| --- | --- |
| "Fallback" or "no key" notice | Add the keys to `.env` and restart |
| Every page goes to the demo | You are on Vercel, or `VOICELINK_DEMO=1` is set. See *On Vercel* |
| "No operation with this code" | The app restarted without a database. Start a new operation |
| "No dongle" in the listener | Plug it in, close other radio programs, and on Windows install the WinUSB driver |
| A channel stays silent | Press talk and find the handset on the waterfall. Factory channels differ between batches |
| No microphone on the phone | Use HTTPS: `npm run dev:https` |
