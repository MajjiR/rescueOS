'use strict';
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const clock = (t) => new Date(t).toLocaleTimeString();
const mhz = (f) => f.toFixed(5).replace(/0{1,2}$/, '');

let state = null; // the last /api/state
let presets = [];
let live = {}; // channel id -> what the last frame said about it
let words = {}; // channel id -> { startedAt, text } while somebody is talking
let cards = {}; // channel id -> its elements
let marks = {};

async function send(path, body) {
  const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const out = await res.json();
  if (!res.ok) notice(`That did not work: ${out.error}.`);
  return res.ok ? out : null;
}
function notice(text) {
  $('notice').textContent = text;
  $('notice').hidden = !text;
}
async function change(patch) {
  notice('');
  if (await send('/api/settings', patch)) await load();
}

// ---------- loading ----------

async function load() {
  state = await (await fetch('/api/state')).json();
  const s = state.settings;
  $('stt').value = s.stt;
  $('rate').value = state.band.rate;
  $('centre').value = state.band.centreMhz.toFixed(4);
  $('gain').value = s.gain_db;
  $('gainText').textContent = `${s.gain_db} dB`;
  const match = presets.find((p) => p.channels.length === s.channels.length && p.channels.every((c, i) => c.freq_mhz === s.channels[i].freq_mhz));
  $('preset').value = match ? match.id : '';
  showStatus(state.status);
  showFacts();
  showRescue();
  buildChannels();
  buildScope();
  showRadios(state.radios);
  $('presetNote').textContent = '';
  if (match && state.heard.length < s.channels.length)
    $('presetNote').textContent = (`Listening to ${state.heard.length} of the ${s.channels.length} channels. The rest are too far away in frequency for one dongle. ${match.note}`);
}

function showStatus(s) {
  const text = { listening: 'Listening', 'no dongle': 'No dongle', stopped: 'Stopped' }[s.state] ?? s.state;
  $('status').textContent = text;
  $('status').className = `pill ${s.state === 'listening' ? 'listening' : 'problem'}`;
  if (s.state === 'no dongle') notice(`Radio problem: ${s.message} Trying again every few seconds.`);
  else if ($('notice').textContent.startsWith('Radio problem')) notice('');
}

function showRescue() {
  const { rescue: r, settings: s } = state, on = r.state === 'connected', off = !s.rescue_code;
  $('rescue').hidden = off;
  $('rescue').className = `pill ${on ? 'listening' : 'problem'}`;
  $('rescue').textContent = on ? `Sending to ${s.rescue_code}` : `${s.rescue_code} not connected`;
  if (document.activeElement !== $('linkUrl')) $('linkUrl').value = s.rescue_url || 'http://localhost:3000';
  if (document.activeElement !== $('linkCode')) $('linkCode').value = s.rescue_code;
  $('unlink').hidden = off;
  $('linkNote').textContent = off ? 'Messages heard from now on are sent to this operation, with their recordings.'
    : on ? `Every message goes to operation ${s.rescue_code}, under Radio.`
    : r.state === 'waiting' ? `${r.message}. Messages are kept here and sent when it works again.` : 'Connecting...';
}

function showFacts() {
  $('listening').textContent = state.heard.length;
  $('narrow').textContent = state.capacity.narrow;
  $('wide').textContent = state.capacity.wide;
  $('computer').textContent = state.capacity.computer == null ? '–' : `~${state.capacity.computer}`;
  $('load').textContent = `${Math.round(state.load * 100)}%`;
}

// ---------- band: spectrum, waterfall, channel marks ----------

// one blue, light to dark: quiet to strong
const RAMP = [[255, 255, 255], [219, 231, 254], [147, 181, 250], [59, 110, 230], [29, 66, 170], [12, 26, 84]];
const shades = new Uint8ClampedArray(256 * 4);
for (let i = 0; i < 256; i++) {
  const x = (i / 255) * (RAMP.length - 1), k = Math.min(RAMP.length - 2, Math.floor(x)), t = x - k;
  for (let c = 0; c < 3; c++) shades[i * 4 + c] = RAMP[k][c] * (1 - t) + RAMP[k + 1][c] * t;
  shades[i * 4 + 3] = 255;
}
const ROWS = 240;
const fall = $('fall'), line = $('line');
let floor = null; // the band's usual background, in half dB

const low = () => state.band.centreMhz - state.band.rate / 2e6;
const share = (f) => (f - low()) / (state.band.rate / 1e6);

function buildScope() {
  const band = `${state.band.rate} ${state.band.centreMhz}`;
  if (buildScope.band !== band) { // keep the picture when only a name changed
    buildScope.band = band;
    floor = null;
    fall.width = 1024;
    fall.height = ROWS;
  }
  const span = state.band.rate / 1e6;
  const step = [0.025, 0.05, 0.1, 0.2, 0.25, 0.5].find((s) => span / s <= 9) ?? 0.5;
  $('axis').replaceChildren();
  for (let f = Math.ceil(low() / step) * step; f < low() + span; f += step) {
    const x = share(f);
    if (x < 0.04 || x > 0.96) continue;
    const t = el('span', '', `${f.toFixed(3)}`);
    t.style.left = `${x * 100}%`;
    $('axis').append(t);
  }
  $('marks').replaceChildren();
  marks = {};
  let lastX = -1, lowered = false;
  const heard = state.settings.channels.filter((c) => state.heard.includes(c.id)).sort((a, b) => a.freq_mhz - b.freq_mhz);
  for (const c of heard) {
    const x = share(c.freq_mhz);
    lowered = x - lastX < 0.08 && !lowered; // neighbours take turns on two lines
    lastX = x;
    const m = el('div', `mark${lowered ? ' low' : ''}`);
    m.style.left = `${x * 100}%`;
    // with many channels only the number fits
    m.append(el('b', '', heard.length > 8 ? String(state.settings.channels.indexOf(c) + 1) : c.name));
    $('marks').append(m);
    marks[c.id] = m;
  }
}

function drawFrame(packed) {
  const raw = atob(packed);
  const bins = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bins[i] = raw.charCodeAt(i);
  const middle = Float32Array.from(bins).sort()[bins.length >> 1];
  floor = floor == null ? middle : floor * 0.95 + middle * 0.05;
  const level = (v) => Math.max(0, Math.min(1, (v - floor - 4) / 90)); // 2 to 47 dB above background
  const ctx = fall.getContext('2d');
  ctx.drawImage(fall, 0, 0, fall.width, ROWS - 1, 0, 1, fall.width, ROWS - 1);
  const row = ctx.createImageData(fall.width, 1);
  for (let i = 0; i < fall.width; i++) row.data.set(shades.subarray(Math.round(level(bins[i]) * 255) * 4, Math.round(level(bins[i]) * 255) * 4 + 4), i * 4);
  ctx.putImageData(row, 0, 0);

  const w = (line.width = line.clientWidth * devicePixelRatio), h = (line.height = 110 * devicePixelRatio);
  const c = line.getContext('2d');
  c.strokeStyle = '#171717';
  c.lineWidth = 1.5 * devicePixelRatio;
  c.beginPath();
  for (let i = 0; i < bins.length; i++) {
    const x = ((i + 0.5) / bins.length) * w, y = h - 6 - Math.max(0, Math.min(1, (bins[i] - floor + 10) / 120)) * (h - 12);
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y);
  }
  c.stroke();
  drawFrame.bins = bins;
}

const at = (e) => low() + ((e.clientX - $('scope').getBoundingClientRect().left) / $('scope').clientWidth) * (state.band.rate / 1e6);
$('scope').addEventListener('pointermove', (e) => {
  if (!state) return;
  const tip = $('tip'), f = at(e), box = $('scope').getBoundingClientRect(), x = e.clientX - box.left;
  const v = drawFrame.bins?.[Math.floor((x / box.width) * 1024)];
  tip.textContent = `${f.toFixed(4)} MHz${v == null ? '' : `, ${Math.max(0, Math.round((v - floor) / 2))} dB above background`}`;
  tip.hidden = false;
  tip.style.left = `${Math.min(box.width - tip.offsetWidth - 6, x + 10)}px`;
});
$('scope').addEventListener('pointerleave', () => { $('tip').hidden = true; });
$('scope').addEventListener('click', (e) => {
  if (!document.body.classList.contains('setup')) return;
  // go to the strongest point near the click, then to the 6.25 kHz grid that handsets use
  const bins = drawFrame.bins;
  let f = at(e);
  if (bins) {
    const i = Math.round(share(f) * 1024 - 0.5);
    let best = i;
    for (let k = Math.max(0, i - 8); k <= Math.min(1023, i + 8); k++) if (bins[k] > (bins[best] ?? 0)) best = k;
    if (bins[best] - floor > 20) f = low() + ((best + 0.5) / 1024) * (state.band.rate / 1e6);
  }
  f = Math.round(f / 0.00625) * 0.00625;
  const channels = state.settings.channels;
  if (channels.some((c) => Math.abs(c.freq_mhz - f) < 0.006)) return notice(`${mhz(f)} MHz is already a channel.`);
  let n = channels.length + 1;
  while (channels.some((c) => c.id === `ch${n}`)) n++;
  change({ channels: [...channels, { id: `ch${n}`, name: `${mhz(f)} MHz`, freq_mhz: f, width_khz: 25 }], rate: state.band.rate, centre_mhz: state.band.centreMhz });
});

// ---------- channels ----------

function buildChannels() {
  const box = $('channels');
  if (box.querySelector('input')) return; // not while a name is being typed
  box.replaceChildren();
  cards = {};
  if (picked && !state.settings.channels.some((c) => c.id === picked)) picked = null;
  for (const c of state.settings.channels) {
    const heard = state.heard.includes(c.id);
    const card = el('div', `channel${heard ? '' : ' out'}`);
    const name = el('button', 'name', c.name), side = el('div', 'side'), now = el('div', 'now');
    const rename = el('button', 'link', 'Rename'), remove = el('button', 'link setup-only', 'Remove');
    name.title = 'Show only this channel';
    name.onclick = () => pick(picked === c.id ? null : c.id);
    rename.setAttribute('aria-label', `Rename ${c.name}`);
    rename.onclick = () => renameChannel(c, name);
    remove.hidden = state.settings.channels.length < 2;
    remove.setAttribute('aria-label', `Remove ${c.name}`);
    remove.onclick = () => change({ channels: state.settings.channels.filter((x) => x.id !== c.id) });
    side.append(el('span', '', mhz(c.freq_mhz)), rename, remove);
    card.append(el('i'), name, side, now);
    box.append(card);
    cards[c.id] = { card, now, heard, freq: c.freq_mhz };
    showQuiet(c.id);
  }
  pick(picked);
}

function renameChannel(c, name) {
  const input = el('input');
  input.type = 'text';
  input.maxLength = 40;
  input.value = c.name;
  input.setAttribute('aria-label', `Name for ${mhz(c.freq_mhz)} MHz`);
  let done = false;
  const finish = (save) => {
    if (done) return;
    done = true;
    const text = input.value.trim();
    input.replaceWith(name);
    if (save && text && text !== c.name) change({ channels: state.settings.channels.map((x) => (x.id === c.id ? { ...x, name: text } : x)) });
    else buildChannels();
  };
  input.onkeydown = (e) => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); };
  input.onblur = () => finish(true);
  name.replaceWith(input);
  input.select();
}

let picked = null; // the channel whose messages are shown, or null for all
function pick(id) {
  picked = id;
  for (const [k, { card }] of Object.entries(cards)) card.classList.toggle('picked', k === id);
  $('feedTitle').textContent = id ? channelName(id) : 'All channels';
  $('showAll').hidden = !id;
  showFeed();
}

/** A quiet channel shows the last thing said on it. */
function showQuiet(id) {
  const k = cards[id];
  if (!k.heard) return void (k.now.textContent = 'Outside this band');
  const last = state.clips.find((c) => c.freqMhz === k.freq && c.text);
  k.now.textContent = last ? `${clock(last.startedAt)}  ${last.text}` : 'Nothing heard yet';
}

function showLive(channels) {
  for (const c of channels) {
    const k = cards[c.id];
    if (!k) continue;
    const before = live[c.id];
    const speaking = c.talking && !c.echo;
    k.card.classList.toggle('talking', speaking);
    marks[c.id]?.classList.toggle('talking', speaking);
    if (c.seconds) k.now.textContent = c.echo ? 'Echo of a louder channel' : `Talking: ${c.radio ?? 'listening...'}  ${c.seconds.toFixed(1)} s`;
    else if (before?.seconds) showQuiet(c.id);
    live[c.id] = c;
    if (!c.seconds) delete words[c.id];
    if (!!before?.seconds !== !!c.seconds || (c.seconds && before?.radio !== c.radio) || before?.echo !== c.echo) showTalking();
  }
}

// ---------- feed ----------

function showTalking() {
  document.querySelectorAll('.clip.live').forEach((e) => e.remove());
  const now = Object.values(live).filter((c) => c.seconds > 0 && !c.echo && cards[c.id] && (!picked || c.id === picked));
  for (const c of now.reverse()) {
    const box = el('div', 'clip live'), who = el('div', 'who');
    who.append(el('strong', '', 'Talking now'), el('span', '', channelName(c.id)), el('span', '', c.radio ?? ''));
    box.append(who, el('div', `said${words[c.id] ? '' : ' none'}`, words[c.id]?.text ?? 'Listening...'));
    $('feed').prepend(box);
  }
}
const channelName = (id) => state.settings.channels.find((c) => c.id === id)?.name ?? id;

let player = null;
function playButton(label, url) {
  const b = el('button', 'link', label);
  b.onclick = () => {
    player?.pause();
    player = new Audio(url);
    player.play().catch(() => notice('This clip could not be played.'));
  };
  return b;
}

function clipView(c) {
  const box = el('div', 'clip'), who = el('div', 'who'), how = el('div', 'how');
  const radio = state.radios.find((r) => r.id === c.radio)?.name ?? c.radioName ?? 'Unknown handset';
  who.append(
    el('strong', '', c.radioSure === false ? `${radio}?` : radio),
    el('span', '', state.settings.channels.find((x) => x.freq_mhz === c.freqMhz)?.name ?? c.channelName), // today's name for it
    el('span', '', clock(c.startedAt)),
    el('span', '', `${(c.durationMs / 1000).toFixed(1)} s`),
  );
  const said = c.text || { recorded: 'Cleaning...', cleaned: c.sttError ? `Not transcribed: ${c.sttError}.` : state.settings.stt === 'off' ? 'Transcription is off.' : 'Transcribing...', transcribed: 'No words recognised.', rejected: c.reason === 'no speech' ? 'Nobody spoke.' : `Not usable: ${c.reason}.` }[c.status];
  box.append(who, el('p', `said${c.text ? '' : ' none'}`, said));
  if (c.unsure?.length) box.append(el('p', 'unsure', `Not certain this was said: ${c.unsure.join(', ')}.`));
  // how it got from radio to words
  const steps = [`Signal ${Math.round(c.snrDb)} dB`];
  if (c.cleanMs != null) steps.push(`cleaned in ${c.cleanMs} ms`);
  if (c.sttMs != null) steps.push(`${c.engine === 'sarvam' ? 'Sarvam' : 'Whisper'} ${(c.sttMs / 1000).toFixed(1)} s${c.textLang ? ` (${c.textLang})` : ''}`);
  if (c.sentTo) steps.push(`sent to ${c.sentTo}`);
  if (c.sendError) steps.push(`not sent: ${c.sendError}`);
  how.append(el('span', '', steps.join(', ')));
  const folder = `/clips/${c.id.split('/').slice(0, -1).map(encodeURIComponent).join('/')}/`;
  if (c.cleanAudio) how.append(playButton('Play', folder + c.cleanAudio));
  how.append(playButton(c.cleanAudio ? 'Play original' : 'Play', folder + c.audio));
  if (c.status === 'cleaned' && (c.sttError || state.settings.stt === 'off')) {
    const again = el('button', 'link', 'Transcribe');
    again.onclick = () => send('/api/transcribe', { id: c.id });
    how.append(again);
  }
  box.append(how);
  return box;
}

function showFeed() {
  const feed = $('feed');
  const freq = picked && cards[picked]?.freq;
  const clips = state.clips.filter((c) => c.status !== 'rejected' && c.text !== '' && (!freq || c.freqMhz === freq));
  feed.replaceChildren(...clips.map(clipView));
  if (!clips.length) feed.append(el('p', 'empty', 'Nothing yet. Talk on a channel and the words appear here.'));
  showTalking();
}

// ---------- handsets ----------

function showRadios(radios) {
  state.radios = radios;
  const box = $('radios');
  if (box.contains(document.activeElement)) return; // not while a name is being typed
  box.replaceChildren();
  if (!radios.length) box.append(el('p', 'empty', 'None heard yet.'));
  for (const r of radios) {
    const row = el('div', 'radio'), name = el('input'), forget = el('button', 'link', 'Forget');
    name.type = 'text';
    name.value = r.name;
    name.maxLength = 40;
    name.setAttribute('aria-label', `Name of ${r.name}`);
    name.onchange = async () => {
      name.blur();
      const out = await send('/api/radios', { id: r.id, name: name.value });
      if (out) showRadios(out.radios);
      showFeed();
    };
    name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
    const tones = [...new Set(Object.values(r.tones).filter(Boolean))];
    const off = `${r.ppm >= 0 ? '+' : '−'}${Math.abs(r.ppm).toFixed(2)} ppm off frequency`;
    row.append(name, el('small', '', `${off}${tones.length ? `, tone ${tones.join(', ')} Hz` : ''}. Heard ${r.heard} time${r.heard === 1 ? '' : 's'}, last on ${r.last_channel}.`), forget);
    forget.onclick = () => send('/api/radios', { id: r.id, forget: true });
    box.append(row);
  }
}

// ---------- controls ----------

$('controls').addEventListener('submit', (e) => {
  e.preventDefault();
  change({ centre_mhz: Number($('centre').value), rate: Number($('rate').value), gain_db: Number($('gain').value) });
});
$('auto').onclick = () => change({ centre_mhz: null, rate: null, gain_db: Number($('gain').value) });
$('gain').oninput = () => { $('gainText').textContent = `${$('gain').value} dB`; };
$('stt').onchange = () => change({ stt: $('stt').value });
$('preset').onchange = () => {
  const p = presets.find((x) => x.id === $('preset').value);
  if (!p) return;
  // names already given to these frequencies are kept
  const names = new Map(state.settings.channels.map((c) => [c.freq_mhz, c.name]));
  change({ channels: p.channels.map((c) => ({ ...c, name: names.get(c.freq_mhz) ?? c.name })), centre_mhz: null, rate: null });
};

$('link').addEventListener('submit', (e) => {
  e.preventDefault();
  change({ rescue_url: $('linkUrl').value.trim(), rescue_code: $('linkCode').value.trim() });
});
$('unlink').onclick = () => change({ rescue_code: '' });
const view = (setup) => {
  document.body.classList.toggle('setup', setup);
  $('viewSetup').setAttribute('aria-pressed', setup);
  $('viewLive').setAttribute('aria-pressed', !setup);
};
$('viewLive').onclick = () => view(false);
$('viewSetup').onclick = () => view(true);
$('showAll').onclick = () => pick(null);

// ---------- live ----------

async function start() {
  const p = await (await fetch('/api/presets')).json();
  presets = p.presets;
  for (const x of presets) $('preset').append(new Option(x.name, x.id));
  for (const r of p.rates) $('rate').append(new Option(`${(r / 1e6).toFixed(3).replace(/0+$/, '')} MHz`, r));
  await load();
  setInterval(async () => {
    const s = await fetch('/api/state').then((r) => r.json()).catch(() => null);
    if (s && s.status.state !== state.status.state) return load(); // changed before the live feed was connected
    if (s) { state.capacity = s.capacity; state.load = s.load; state.rescue = s.rescue; showFacts(); showRescue(); }
  }, 3000);

  const events = new EventSource('/api/events');
  const on = (name, fn) => events.addEventListener(name, (e) => fn(JSON.parse(e.data)));
  let dropped = false;
  events.onerror = () => { dropped = true; showStatus({ state: 'Disconnected' }); };
  events.onopen = () => { if (dropped) load(); dropped = false; };
  on('frame', (f) => {
    if (state.band.rate) drawFrame(f.spectrum);
    showLive(f.channels);
  });
  on('status', (s) => { state.status = s; if (s.state === 'listening') load(); else showStatus(s); });
  on('settings', load);
  on('rescue', (r) => { state.rescue = r; showRescue(); });
  on('radios', (r) => showRadios(r.radios));
  on('words', (w) => { words[w.channel] = w; showTalking(); });
  on('clip', (c) => {
    const i = state.clips.findIndex((x) => x.id === c.id);
    if (i >= 0) state.clips[i] = c;
    else state.clips.unshift(c);
    const id = Object.keys(cards).find((k) => cards[k].freq === c.freqMhz);
    if (id && !live[id]?.seconds) showQuiet(id);
    showFeed();
  });
}
start().catch(() => notice('The listener is not answering. Is it still running?'));
