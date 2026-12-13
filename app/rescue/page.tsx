'use client';
// Command centre: start an operation, then watch and direct it.
import { useCallback, useEffect, useRef, useState } from 'react';
import Connectors from '@/components/Connectors';
import AreaFinder, { KnownPlaces } from '@/components/AreaFinder';
import AskBox from '@/components/AskBox';
import ExportExcel from '@/components/ExportExcel';
import { Unclear } from '@/components/Heard';
import LivePanel, { useRadioFeed } from '@/components/LivePanel';
import OpReport from '@/components/OpReport';
import QuietAlerts from '@/components/QuietAlerts';
import OpMap, { UNIT_ICON, type Spot } from '@/components/OpMap';
import RadioFeed from '@/components/RadioFeed';
import LiveWidgets from '@/components/LiveWidgets';
import TemplateMaker, { removeTemplate } from '@/components/TemplateMaker';
import TemplatePreview, { type Previewed } from '@/components/TemplatePreview';
import Widgets from '@/components/Widgets';
import ZoneList from '@/components/ZoneList';
import ZonePicker from '@/components/ZonePicker';
import { tiles } from '@/lib/board';
import { briefing, inProgress } from '@/lib/briefing';
import { useOp, useVoiceStatus } from '@/lib/client';
import { inDemo } from '@/lib/demo/mode';
import { listenTo } from '@/lib/ear';
import { DEFAULTS } from '@/lib/live-widgets';
import { placeName } from '@/lib/place';
import { needText } from '@/lib/phrases';
import { SCENARIOS } from '@/lib/scenarios';
import { previewOf } from '@/lib/template-samples';
import { clock, watched, type Watch } from '@/lib/watch';
import { WIDGETS } from '@/lib/widgets';
import { listen, sttSupported, type Listening } from '@/lib/speech';
import type { Incident, LatLng, Message, MyTemplate, Need, OpSummary, Report, ScenarioId, Snapshot, Unit, UnitKind } from '@/lib/types';

const SCENARIO_TAG: Record<ScenarioId, string> = { general: 'General', cyclone: 'Cyclone', flood: 'Flood', earthquake: 'Earthquake', fire: 'Fire', pandemic: 'Pandemic', crowd: 'Event', medical: 'Medical', mining: 'Mining', police: 'Police', aviation: 'Air base', oilrig: 'Oil rig', industry: 'Industry' };
const UNIT_KIND: Record<UnitKind, string> = { team: 'Team', boat: 'Boat', ambulance: 'Ambulance', airlift: 'Helicopter', fire: 'Fire engine', supply: 'Supplies' };

const ago = (t: number, now: number) => {
  const s = Math.max(0, Math.round((now - t) / 1000));
  return s < 5 ? 'now' : s < 60 ? `${s}s ago` : `${Math.round(s / 60)} min ago`;
};
const km = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);

// ---------- icons (simple line drawings) ----------

const ICONS = {
  home: 'M3 10.5 12 3l9 7.5M5.5 9.5V20h13V9.5',
  zone: 'M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21zM12 13a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  play: 'M7 4.5v15l12-7.5z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  map: 'M9 4 3 6.5v13.5L9 17.5l6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20',
  units: 'M2.5 7h11v9h-11zM13.5 10h4l3 3v3h-7M6.5 18.5a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5zM17 18.5a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5z',
  channel: 'M4 5h16v11H9l-5 4z',
  phone: 'M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5zM11 18.5h2',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.5h.01',
  plus: 'M12 5v14M5 12h14',
  pin: 'M9 3.5h6l-1 6 3.5 3.5h-11L10 9.5zM12 13v7.5',
  arrow: 'M12 19V5M6 11l6-6 6 6',
} as const;

function Icon({ name, size = 16 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

// ---------- shell ----------

type View = 'home' | 'zone';
const here = () => (inDemo() ? '/demo' : '/rescue'); // the same dashboard is the public demo

export default function CommandCentre() {
  const [code, setCode] = useState<string | null>(null);
  const [view, setView] = useState<View>('home');
  const [zoneName, setZoneName] = useState('');
  const [template, setTemplate] = useState<string | null>(null); // chosen before the zone
  const voice = useVoiceStatus();
  const [phones, setPhones] = useState(false); // phones are extra: everything about them shows only when added
  useEffect(() => { try { setPhones(localStorage.getItem('voicelink-phones') === '1'); } catch { /* stays off */ } }, []);
  const togglePhones = () => { try { localStorage.setItem('voicelink-phones', phones ? '0' : '1'); } catch { /* for this visit only */ } setPhones(!phones); };
  const [notice, setNotice] = useState(true); // the no-key popup, shown once per visit

  useEffect(() => {
    setCode(new URLSearchParams(window.location.search).get('op')?.toUpperCase() ?? null);
  }, []);

  const open = (next: string | null) => {
    setCode(next);
    setView('home');
    window.history.replaceState(null, '', next ? `${here()}?op=${next}` : here());
    window.scrollTo(0, 0);
  };
  const go = (v: View, anchor?: string) => {
    setCode(null);
    setView(v);
    window.history.replaceState(null, '', here());
    setTimeout(() => (anchor ? document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth' }) : window.scrollTo(0, 0)), 60);
  };

  return (
    <div className={`shell${code ? ' op' : ''}`}>
      <aside className="sidebar">
        <div className="sb-head">
          <div className="sb-title"><a href="/" title="About VoiceLink OS" style={{ display: 'block', fontSize: 11, fontWeight: 500, color: 'var(--mute)', marginBottom: 2 }}>← Home</a>VoiceLink <span>OS</span></div>
          <span className="pill">Prototype</span>
        </div>
        <nav>
          <button title="Operations" className={`sb-item ${!code && view === 'home' ? 'on' : ''}`} onClick={() => go('home')}><Icon name="home" />Operations</button>

          <div className="sb-sec">Start</div>
          {!inDemo() && <button title="Create a zone" className={`sb-item ${!code && view === 'zone' ? 'on' : ''}`} onClick={() => { setZoneName(''); setTemplate(null); go('zone'); }}><Icon name="zone" />Create a zone</button>}
          <button title="Templates" className="sb-item" onClick={() => go('home', 'scenarios')}><Icon name="play" />Templates</button>

          {phones && <><div className="sb-sec">Field</div>
          <a title="Responder phone" className="sb-item" href={code ? `/m?code=${code}` : '/m'} target="_blank"><Icon name="phone" />Responder phone</a>
          <a title="Resident phone" className="sb-item" href={code ? `/m?code=${code}&role=victim` : '/m?role=victim'} target="_blank"><Icon name="phone" />Resident phone <span className="pill green">Help</span></a></>}

          <div className="sb-sec">More</div>
          <button title="How it works" className="sb-item" onClick={() => go('home', 'how')}><Icon name="info" />How it works</button>
        </nav>
        {voice !== null && (
          <p className={`sb-status ${voice ? 'on' : ''}`} title={voice ? 'Speech and translation are on' : 'No speech key set: using the phone\'s own recognition'}>
            <i />{voice ? 'Voice AI on' : 'Basic voice mode'}
          </p>
        )}
      </aside>

      {voice === false && notice && !code && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="No API key found">
          <div className="modal-box">
            <span className="tag sim">Fallback mode</span>
            <h2>No API key found</h2>
            <p>
              VoiceLink OS is running without a Sarvam AI key. Nothing is broken: speech uses your browser&apos;s own microphone and
              understanding uses OpenAI when it is set up, or built-in keyword rules.
            </p>
            <p>
              The quickest way to see it work is to <b>play a simulation</b>: a scripted operation with reports in three
              languages, duplicates, dispatch and a live map.
            </p>
            <p className="modal-small">To switch everything on, put SARVAM_API_KEY and OPENAI_API_KEY in a .env file (see .env.example) and restart.</p>
            <div className="row">
              <button className="pbtn dark" onClick={() => { setNotice(false); go('home', 'scenarios'); }}>Play a simulation</button>
              <button className="pbtn soft" onClick={() => setNotice(false)}>Continue</button>
            </div>
          </div>
        </div>
      )}
      <div className={`main${code ? ' ctl-main' : ''}`}>
        {code ? (
          <Operation code={code} leave={() => open(null)} phones={phones} togglePhones={togglePhones} />
        ) : view === 'zone' ? (
          <NewZone key={`${template}${zoneName}`} initialName={zoneName} preset={template} open={open} back={() => go('home')} />
        ) : (
          <Landing phones={phones} togglePhones={togglePhones} open={open} newZone={(name, t) => { setZoneName(name); setTemplate(t ?? null); go('zone'); }} />
        )}
      </div>
    </div>
  );
}

// ---------- start screen ----------

async function startOp(body: Record<string, unknown>): Promise<string | null> {
  const res = await fetch('/api/ops', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return (await res.json().catch(() => null))?.code ?? null;
}

/** Shows or hides everything about phones. */
function AddPhone({ on, toggle, small }: { on: boolean; toggle: () => void; small?: boolean }) {
  if (inDemo()) return null; // no phone can join an operation that lives in one browser
  return <button className={`pbtn ${on ? 'dark' : 'soft'}${small ? ' small' : ''}`} aria-pressed={on} onClick={toggle}><Icon name="phone" size={15} />{on ? 'Hide phone' : 'Add phone'}</button>;
}

function Landing({ open, newZone, phones, togglePhones }: { open: (code: string) => void; newZone: (name: string, template?: string) => void; phones: boolean; togglePhones: () => void }) {
  const [ops, setOps] = useState<OpSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<ScenarioId | 'all'>('all');
  const demo = inDemo(); // the public demo only plays simulations
  const templates = demo ? SCENARIOS.filter((s) => s.script.length) : SCENARIOS;
  const [name, setName] = useState('');
  const [mine, setMine] = useMine();

  useEffect(() => {
    const load = () => fetch('/api/ops', { cache: 'no-store' }).then((r) => r.json()).then((list) => { setOps(list); setLoaded(true); }).catch(() => {});
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, []);

  const pin = (code: string, on: boolean) => {
    setOps((all) => all.map((o) => (o.code === code ? { ...o, pinned: on } : o)));
    void fetch(`/api/ops/${code}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'pin', on }) }).catch(() => {}); // the list reloads and shows what was kept
  };
  const activate = (code: string, on: boolean) => {
    setOps((all) => all.map((o) => (o.code === code ? { ...o, active: on } : o)));
    void fetch(`/api/ops/${code}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'active', on }) }).catch(() => {});
  };
  const [preview, setPreview] = useState<{ t: Previewed; id: string; plays?: ScenarioId } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null); // asked once more before a template goes

  const start = async (scenarioId: ScenarioId) => {
    setBusy(true);
    try {
      const code = await startOp({ scenarioId, simulate: true });
      if (code) open(code);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <header className="topbar">
        <span className="tb-title">Operations</span>
        <span className="grow" />
        {phones && <a className="pbtn soft" href="/m" target="_blank">Open phone page</a>}
        <AddPhone on={phones} toggle={togglePhones} />
        {!demo && <button className="pbtn dark" onClick={() => newZone('')}><Icon name="plus" size={15} />Create a zone</button>}
      </header>

      <section className="hero">
        <h1>{demo ? 'Pick a simulation' : 'Start an operation'}</h1>
        <p>
          {demo ? 'Each one is a scripted day on the radio.' : 'Say where it is, and connect your walkie-talkies to it.'} What people ask for, warn about and finish becomes one live
          picture, in any of their languages.
        </p>
        {!demo && <form className="promptbox" onSubmit={(e) => { e.preventDefault(); newZone(name.trim()); }}>
          <textarea
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); newZone(name.trim()); } }}
            placeholder="Type what you need and where, for example “Crowd control at Cubbon Park, Bengaluru, 1 km around”. The zone is drawn for you."
            aria-label="What you need and where"
          />
          <button className="send" aria-label="Find the place"><Icon name="arrow" size={18} /></button>
        </form>}
        {!demo && <KnownPlaces className="middle" pick={(place) => newZone(place)} />}
      </section>

      {!demo && <ZoneList ops={ops} loaded={loaded} open={open} pin={pin} activate={activate} pinIcon={<Icon name="pin" />} />}

      {preview && (
        <TemplatePreview t={preview.t} close={() => setPreview(null)}>
          {preview.plays && <button className={`pbtn ${demo ? 'dark' : 'soft'}`} disabled={busy} onClick={() => start(preview.plays!)}>Play simulation</button>}
          {!demo && <button className="pbtn dark" onClick={() => newZone('', preview.id)}>Use template</button>}
        </TemplatePreview>
      )}

      <section className="block" id="scenarios">
        <div className="block-head">
          <h2>Templates</h2>
          <div className="tabs">
            {(['all', ...templates.map((s) => s.id)] as (ScenarioId | 'all')[]).map((f) => (
              <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{f === 'all' ? 'All' : SCENARIO_TAG[f]}</button>
            ))}
          </div>
        </div>
        {!demo && <TemplateMaker saved={(t) => setMine((all) => [t, ...all])} />}
        <div className="scenarios">
          {!demo && filter === 'all' && mine.map((t) => (
            <article key={t.id} className="scenario">
              <span className={`tile ${t.base}`}>{t.title.slice(0, 2)}</span>
              <h3>{t.title}</h3>
              <small>Made by you</small>
              <p>{t.brief}</p>
              <small className="sc-has">{t.units.length} team{t.units.length === 1 ? '' : 's'}. Watches {t.widgets.map((w) => w.title).join(', ')}.</small>
              <div className="row">
                {removing === t.id ? <>
                  <button className="pbtn dark small" onClick={() => { setMine((all) => all.filter((x) => x.id !== t.id)); setRemoving(null); void removeTemplate(t.id); }}>Yes, delete it</button>
                  <button className="pbtn soft small" onClick={() => setRemoving(null)}>Keep it</button>
                </> : <>
                  <button className="pbtn dark small" onClick={() => newZone('', t.id)}>Use template</button>
                  <button className="pbtn soft small" onClick={() => setPreview({ t, id: t.id })}>Preview</button>
                  <button className="pbtn soft small" onClick={() => setRemoving(t.id)}>Delete</button>
                </>}
              </div>
            </article>
          ))}
          {templates.filter((s) => filter === 'all' || s.id === filter).map((s) => (
            <article key={s.id} className="scenario">
              <span className={`tile ${s.id}`}>{SCENARIO_TAG[s.id].slice(0, 2)}</span>
              <h3>{s.title}</h3>
              <small>{s.where}</small>
              <p>{s.brief}</p>
              {!demo && <small className="sc-has">{s.units.length} teams. {DEFAULTS[s.id].length ? `Watches ${DEFAULTS[s.id].map((w) => w.title).join(', ')}.` : 'Works for anything.'}</small>}
              {demo && WIDGETS[s.id] && <small className="sc-has">{s.units.length} teams. Shows {WIDGETS[s.id]!.map((w) => (/^[A-Z]\d|^[A-Z]{2}/.test(w.title) ? w.title : w.title[0].toLowerCase() + w.title.slice(1))).join(', ')}.</small>}
              <div className="row">
                {!demo && <button className="pbtn dark small" onClick={() => newZone('', s.id)}>Use template</button>}
                <button className="pbtn soft small" onClick={() => setPreview({ id: s.id, plays: s.script.length ? s.id : undefined, t: {
                  title: s.title, brief: s.brief, units: s.units, ...previewOf(s.id),
                  tasks: s.script.flatMap((x) => ('say' in x && x.means && 'task' in x.means && !x.means.again ? [`${x.means.task}, ${x.at}`] : [])).slice(0, 3),
                } })}>Preview</button>
                {s.script.length > 0 && <button className={`pbtn ${demo ? 'dark' : 'soft'} small`} disabled={busy} onClick={() => start(s.id)}>Play simulation</button>}
              </div>
            </article>
          ))}
        </div>
        <p className="note">
          <b>Play simulation</b> runs a scripted operation so you can watch the whole flow without a team. The voices are scripted;
          the extraction, grouping and dispatch are the real code.{!demo && <> <b>Use template</b> asks where, then opens an empty operation for real radios{phones ? ' and phones' : ''}. Its widgets fill from what people say.</>}
        </p>
      </section>

      <section className="block" id="how">
        <div className="block-head"><h2>How it works</h2></div>
        <ol className="steps">
          {demo ? <>
            <li><b>The zone is set up once.</b> Its gates and buildings become names the AI listens for.</li>
            <li><b>The radios are connected.</b> A small USB dongle hears the walkie-talkies you already have.</li>
          </> : <>
            <li><b>Create a zone.</b> Type where it is, or draw it on the map, and choose the type of operation. Each zone is its own session with a 4-character code.</li>
            <li><b>Connect the radios.</b> Enter this address and the code in the radio listener.{phones && ' Phones can join with the same code.'}</li>
          </>}
          <li><b>People just talk.</b> Requests and warnings become actions, placed at the gate or building that was named.</li>
          <li><b>You coordinate.</b> See what is open, who is on it and what was warned about, and send a unit.</li>
          <li><b>It closes by voice.</b> &ldquo;Gate A is resolved&rdquo; resolves it here. If it is not clear which action was meant, you are asked.</li>
        </ol>
      </section>
    </>
  );
}

/** The templates people made here, and a way to change the list. */
function useMine() {
  const state = useState<MyTemplate[]>([]);
  const set = state[1];
  useEffect(() => {
    if (!inDemo()) fetch('/api/templates', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])).then(set).catch(() => {});
  }, [set]);
  return state;
}

// ---------- draw a zone ----------

function NewZone({ initialName, preset, open, back }: { initialName: string; preset: string | null; open: (code: string) => void; back: () => void }) {
  const [name, setName] = useState('');
  const [template, setTemplate] = useState(preset ?? 'general'); // a type of operation, or the id of one people made
  const [mine] = useMine();
  const kinds = [...mine, ...SCENARIOS];
  const chosen = kinds.find((k) => k.id === template) ?? SCENARIOS[0];
  const [center, setCenter] = useState<LatLng | null>(null);
  const [radius, setRadius] = useState(2000);
  const [shape, setShape] = useState<'circle' | 'polygon'>('circle');
  const [points, setPoints] = useState<LatLng[]>([]);
  const [outlined, setOutlined] = useState(false); // the corners came from the map, so a stray click does not add one
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const locate = () => {
    setError('');
    if (!navigator.geolocation) return setError('This browser cannot give a position. Click the map instead.');
    navigator.geolocation.getCurrentPosition(
      (p) => setCenter({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setError('Position not available. Click the map instead.'),
    );
  };

  const create = async () => {
    if (shape === 'circle' && !center) return setError('Click the map to place the centre of the zone.');
    if (shape === 'polygon' && points.length < 3) return setError('Click at least three points on the map to outline the zone.');
    setBusy(true);
    const zone = shape === 'polygon' ? { name: name.trim() || 'Zone', polygon: points } : { name: name.trim() || 'Zone', center, radius };
    const made = mine.some((t) => t.id === template);
    const code = await startOp({ ...(made ? { templateId: template } : { scenarioId: template }), simulate: false, zone }).catch(() => null);
    if (code) await listenTo(code); // when the radio listener runs on this computer
    setBusy(false);
    if (code) open(code);
    else setError('Could not create the zone. Is the server running?');
  };

  return (
    <>
      <header className="topbar">
        <span className="tb-title">Create a zone</span>
        <span className="grow" />
        <button className="pbtn soft" onClick={back}>Cancel</button>
        <button className="pbtn dark" disabled={busy} onClick={create}>{busy ? 'Starting…' : 'Create zone and start listening'}</button>
      </header>
      <div className="zonegrid">
        <div className="zoneform">
          <AreaFinder first={initialName} kinds={kinds} preset={preset} set={(a) => {
            setError('');
            if (a.name) setName(a.name);
            if (a.template) setTemplate(a.template);
            if (a.center) setCenter(a.center);
            if (a.radius) setRadius(a.radius);
            if (a.outline) { setPoints(a.outline); setShape('polygon'); setOutlined(true); }
            else if (a.outline === null) { setPoints([]); setShape('circle'); setOutlined(false); }
          }} />
          <p className="lead">Or fill it in and draw it yourself. Gates and buildings are taken from the map when it has them; others appear when people say them.</p>
          <label>Area name
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="for example, College campus" />
          </label>
          <label>Template
            <select value={template} onChange={(e) => setTemplate(e.target.value)}>
              {mine.length > 0 && <optgroup label="Made by you">{mine.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</optgroup>}
              <optgroup label="Ready-made">{SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</optgroup>
            </select>
            <small>Sets which kinds of unit are available: {chosen.units.map((u) => u.name).join(', ')}.</small>
          </label>
          <label>Shape of the zone
            <div className="tabs boxed">
              <button type="button" className={shape === 'circle' ? 'on' : ''} onClick={() => { setShape('circle'); setError(''); }}>Circle</button>
              <button type="button" className={shape === 'polygon' ? 'on' : ''} onClick={() => { setShape('polygon'); setError(''); }}>Polygon</button>
            </div>
          </label>
          {shape === 'circle' ? (
            <>
              <label>Radius: {km(radius)}
                <input type="range" min={300} max={15000} step={100} value={radius} onChange={(e) => setRadius(Number(e.target.value))} />
              </label>
              <div className="row">
                <button className="pbtn soft small" onClick={locate}>Use my location</button>
                <small>{center ? `Centre ${center.lat.toFixed(4)}, ${center.lng.toFixed(4)}` : 'No centre yet — click the map'}</small>
              </div>
            </>
          ) : (
            <>
              <small>{outlined ? 'This is the outline from the map. Clear it to draw your own.' : 'Zoom in to the area, then click each corner of the zone in order. Three or more points make a zone.'}</small>
              <div className="row">
                {!outlined && <button className="pbtn soft small" disabled={!points.length} onClick={() => setPoints(points.slice(0, -1))}>Undo last point</button>}
                <button className="pbtn soft small" disabled={!points.length} onClick={() => { setPoints([]); setOutlined(false); }}>Clear</button>
                <small>{points.length} point{points.length === 1 ? '' : 's'}</small>
              </div>
            </>
          )}
          {error && <p className="warn">{error}</p>}
        </div>
        <ZonePicker shape={shape} center={center} radius={radius} points={points} fit={outlined}
          onClick={(p) => { setError(''); if (shape === 'polygon') { if (!outlined) setPoints((cur) => [...cur, p]); } else setCenter(p); }} />
      </div>
    </>
  );
}

// ---------- one operation ----------

function Operation({ code, leave, phones, togglePhones }: { code: string; leave: () => void; phones: boolean; togglePhones: () => void }) {
  const { snap, status, act, refresh } = useOp(code, inDemo() ? 400 : 1200);
  const radio = useRadioFeed(code);
  const [now, setNow] = useState(0);
  const [moving, setMoving] = useState(false);
  const [draft, setDraft] = useState<LatLng[] | null>(null); // a polygon being drawn on the map
  const [tabSet, setTab] = useState<'radio' | 'channel' | 'units' | 'places' | 'ask' | 'radar' | null>(null);
  const [clearing, setClearing] = useState(false); // asking before everything is cleared
  const [live, setLive] = useState(true); // the live radio panel under the header
  const [placing, setPlacing] = useState<string | null>(null); // the place whose position is being set
  const [list, setList] = useState<'open' | 'resolved'>('open');
  const [report, setReport] = useState(false);
  // the map goes to the place of whatever was just said, and to one the officer clicks
  const [spot, setSpot] = useState<Spot | null>(null);
  const showItem = (i: Incident) => setSpot({ at: i.loc, name: placeName(i), key: Date.now(), guess: !i.located });
  const seen = useRef(0);
  useEffect(() => {
    if (!snap) return;
    const at = (i: Incident) => Math.max(i.createdAt, i.updates.at(-1)?.at ?? 0, ...snap.reports.filter((r) => r.incidentId === i.id).map((r) => r.at));
    const last = snap.incidents.filter((i) => !i.dupOf).map((i) => ({ i, t: at(i) })).sort((a, b) => b.t - a.t)[0];
    const before = seen.current;
    seen.current = Math.max(before, last?.t ?? 1);
    if (before && last && last.t > before && (last.i.located || last.i.fields.landmark)) setSpot({ at: last.i.loc, name: placeName(last.i), key: last.t, guess: !last.i.located });
  }, [snap]);
  const tab = tabSet ?? (snap?.sim ? 'channel' : 'ask'); // real messages are in the live panel; a simulation's are the channel
  const shownTab = tab === 'radar' && !phones ? 'ask' : tab; // the radar shows people with phones
  const closeReport = useCallback(() => setReport(false), []);
  const [connectors, setConnectors] = useState(false); // the Telegram bot
  const closeConnectors = useCallback(() => setConnectors(false), []);
  // timers count on between updates, by the server's clock
  useEffect(() => {
    if (!snap) return;
    const ahead = snap.now - Date.now();
    const tick = () => setNow(Date.now() + ahead);
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [snap]);

  if (status === 'missing')
    return (
      <>
        <header className="topbar"><span className="tb-title">Operation {code}</span></header>
        <p className="empty">No rescue operation with code <b>{code}</b>. The server may have restarted.</p>
        <button className="pbtn soft" onClick={leave}>All operations</button>
      </>
    );
  if (!snap) return <p className="empty">Connecting…</p>;

  const queue = snap.incidents.filter((i) => i.status === 'open' && !i.dupOf);
  const resolved = snap.incidents.filter((i) => i.status === 'resolved' && !i.dupOf).sort((a, b) => (b.updates.at(-1)?.at ?? 0) - (a.updates.at(-1)?.at ?? 0));
  const seenOnMap = phones ? snap : { ...snap, members: [] }; // people are only known from their phones
  const approximate = new Set(snap.places.filter((p) => p.source === 'heard').map((p) => p.name));
  const watch = watched(snap, now);
  const c = snap.counters;
  const totals = Object.entries(snap.totals) as [Need, { qty: number; places: number }][];
  const sim = snap.sim;
  // a template's own widgets, in step with its story. Sample readings, so never in a real operation
  const widgets = sim && WIDGETS[snap.scenarioId];
  const story = SCENARIOS.find((s) => s.id === snap.scenarioId)?.script ?? [];
  // where phones should go: this address, or in development the computer's Wi-Fi address
  const local = typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
  const phoneUrl =
    (local && process.env.NODE_ENV === 'development' && snap.phoneUrls[0]) ||
    (typeof window !== 'undefined' ? `${window.location.origin}/m?code=${snap.code}` : '');

  return (
    <div className={`ctl${live ? ' live' : ''}`}>
      <header className="ctl-top">
        <span className={`stag ${snap.scenarioId}`}>{SCENARIO_TAG[snap.scenarioId]}</span>
        <h1 title={snap.name}>{sim ? snap.name.split(' · ')[0] : snap.name}</h1>
        {status === 'offline' ? (
          <span className="tag bad">Server unreachable</span>
        ) : sim ? (
          <div className="ctl-sim">
            <span className="tag">Simulation</span>
            <span>{sim.done ? 'Finished' : sim.running ? 'Playing' : 'Paused'} · {sim.step}/{sim.steps}</span>
            <progress max={sim.steps} value={sim.step} aria-label="Simulation progress" />
            {!sim.done && <button className="pbtn soft small" onClick={() => act({ type: 'sim', running: !sim.running })}>{sim.running ? 'Pause' : 'Play'}</button>}
            <div className="tabs">
              {[1, 2, 4].map((x) => <button key={x} className={sim.speed === x ? 'on' : ''} onClick={() => act({ type: 'sim', speed: x })}>{x}×</button>)}
            </div>
            <button className="pbtn ghost small" onClick={() => act({ type: 'sim', restart: true })}>Restart</button>
          </div>
        ) : !snap.active ? (
          <span className="tag">Inactive</span>
        ) : (
          <span className="tag ok">Live{phones && ` · ${snap.members.length} ${snap.members.length === 1 ? 'phone' : 'phones'}`}</span>
        )}
        <span className="grow" />
        {!sim && snap.hasScript && <button className="pbtn soft small" onClick={() => act({ type: 'sim' })}>Play the scenario</button>}
        {(!sim || phones) && <span className="join" title="The code of this operation"><span className="code">{snap.code}</span></span>}
        <button className="pbtn soft small" onClick={() => setConnectors(true)}>Connectors</button>
        <button className="pbtn soft small" onClick={() => setReport(true)}>Report</button>
        <ExportExcel code={snap.code} />
        <button className="pbtn soft small" aria-expanded={live} aria-controls="live-radio" onClick={() => setLive(!live)}>Live radio <span aria-hidden="true">{live ? '▴' : '▾'}</span></button>
        <AddPhone small on={phones} toggle={togglePhones} />
      </header>

      <QuietAlerts late={watch.filter((w) => w.late)} heard={(incidentId) => void act({ type: 'heardFrom', incidentId })} />
      {phones && (
        <section className="ctl-card ctl-phone" aria-label="Phones">
          <p><b>Open on a phone:</b> <span className="ph-url">{phoneUrl}</span> (join code {snap.code})</p>
          <a className="pbtn dark small" href={`/m?code=${snap.code}`} target="_blank">Responder phone</a>
          <a className="pbtn soft small" href={`/m?code=${snap.code}&role=victim`} target="_blank">Resident phone</a>
        </section>
      )}
      {!snap.active && (
        <section className="ctl-card ctl-phone" role="status">
          <p><b>This zone is inactive.</b> Everything is kept, but new radio messages are not taken in.</p>
          <button className="pbtn dark small" onClick={() => act({ type: 'active', on: true })}>Activate</button>
        </section>
      )}
      {report && <OpReport code={snap.code} close={closeReport} />}
      {connectors && <Connectors snap={snap} refresh={refresh} close={closeConnectors} />}
      <Unclear list={radio.feed?.transmissions ?? []} code={snap.code} reload={radio.reload} />
      {live && <LivePanel snap={snap} feed={radio.feed} act={act} />}

      <div className="ctl-stats">
        {tiles(snap, now).map((m) => <Stat key={m.label} n={m.n} label={m.label} tone={m.tone} />)}
      </div>

      {widgets && <Widgets list={widgets} t={sim.step ? story[Math.min(sim.step, story.length) - 1]?.t ?? 0 : 0} end={story.at(-1)?.t ?? 1} />}

      {!sim && <LiveWidgets list={snap.widgets} requests={snap.incidents} now={now || snap.now} remove={(id) => void act({ type: 'removeWidget', id })} />}

      <div className="ctl-body">
        <section className="ctl-card ctl-queue">
          <div className="ctl-h">
            <h2>Actions</h2>
            <div className="tabs">
              <button className={list === 'open' ? 'on' : ''} aria-pressed={list === 'open'} onClick={() => setList('open')}>Open {queue.length}</button>
              <button className={list === 'resolved' ? 'on' : ''} aria-pressed={list === 'resolved'} onClick={() => setList('resolved')}>Resolved {resolved.length}</button>
            </div>
          </div>
          {clearing && (
            <div className="ctl-clear" role="alertdialog" aria-label="Clear everything">
              <p><b>Clear all requests, messages and recordings?</b> The zone, places and teams stay.{sim && ' The simulation pauses.'} You can undo this until you clear again.</p>
              <button className="pbtn dark small" onClick={() => { void act({ type: 'clearAll' }); setClearing(false); }}>Yes, clear all</button>
              <button className="pbtn soft small" autoFocus onClick={() => setClearing(false)}>Cancel</button>
            </div>
          )}
          <div className="ctl-brief">
            <p role="status">{snap.board?.fresh ? snap.board.situation : briefing(snap)}</p>
            <label className="ctl-quiet">Alert after <select value={snap.quietAfterSec} onChange={(e) => act({ type: 'quietAfter', seconds: Number(e.target.value) })}>
              {[30, 60, 120, 300, 600, 900].map((s) => <option key={s} value={s}>{s < 60 ? `${s} sec` : `${s / 60} min`}</option>)}
            </select> of silence</label>
            {snap.clearedAt !== null && <button className="undo" title="Bring back what was cleared, next to anything new" onClick={() => void act({ type: 'undoClear' })}>Undo clear</button>}
            {!clearing && <button disabled={!snap.incidents.length && !snap.messages.length} onClick={() => setClearing(true)}>Clear all</button>}
          </div>
          <div className="ctl-scroll" id="incidents">
            {list === 'open' ? (
              <>
                <NextSteps snap={snap} act={act} onShow={showItem} />
                {queue.length === 0 && (
                  <div className="ctl-empty"><b>No open actions</b><p>What people ask for or warn about on the radio appears here, most urgent first.</p></div>
                )}
                {queue.map((inc) => (
                  <IncidentCard key={inc.id} inc={inc} snap={snap} now={now} act={act} watch={watch.find((w) => w.inc.id === inc.id)}
                    onShow={() => showItem(inc)}
                    onPlace={inc.fields.landmark && approximate.has(inc.fields.landmark) ? () => { setDraft(null); setMoving(false); setPlacing(inc.fields.landmark); } : undefined} />
                ))}
              </>
            ) : (
              <>
                {resolved.length === 0 && <div className="ctl-empty"><b>Nothing resolved yet</b><p>When someone says &ldquo;Gate A is resolved&rdquo;, it moves here.</p></div>}
                {resolved.map((inc) => <ResolvedCard key={inc.id} inc={inc} now={now} act={act} />)}
              </>
            )}
          </div>
          {totals.length > 0 && (
            <div className="ctl-need">
              <small>Still needed</small>
              <div>{totals.map(([n, t]) => <span key={n} className="chip need">{needText(n, t.qty || undefined, 'en')}</span>)}</div>
            </div>
          )}
        </section>

        <section className="ctl-card ctl-map">
          <div className="ctl-mapbg">
            <OpMap
              snap={seenOnMap}
              draft={draft ?? undefined}
              spot={draft || moving || placing ? null : spot}
              onPick={
                placing ? (p) => { act({ type: 'place', name: placing, at: p }); setPlacing(null); }
                : draft ? (p) => setDraft((cur) => [...(cur ?? []), p])
                : moving ? (p) => { act({ type: 'zone', center: p, radius: snap.zone.radius }); setMoving(false); }
                : undefined
              }
            />
            {spot && !draft && !moving && !placing && <button className="pbtn soft small map-all" onClick={() => setSpot(null)}>Show whole zone</button>}
            <details className="ctl-legend">
              <summary>Legend</summary>
              <div>
                <span><i className="dot p1" />P1</span><span><i className="dot p2" />P2</span><span><i className="dot p3" />P3</span><span><i className="dot p4" />P4</span>
                <span><i className="dot blockedx" />Blocked</span>{phones && <><span><i className="dot person" />Responder</span><span><i className="dot volunteer" />Volunteer</span><span><i className="dot victim" />Resident</span></>}<span><i className="sq" />Unit</span>
              </div>
            </details>
          </div>
          <div className="ctl-zone zonebar">
            <b>{placing ? placing : 'Zone'}</b>
            {placing ? (
              <>
                <span className="grow">Click its position on the map</span>
                <button className="pbtn ghost small" onClick={() => setPlacing(null)}>Cancel</button>
              </>
            ) : draft ? (
              <>
                <span className="grow">Click each corner · {draft.length} point{draft.length === 1 ? '' : 's'}</span>
                <button className="pbtn ghost small" disabled={!draft.length} onClick={() => setDraft(draft.slice(0, -1))}>Undo</button>
                <button className="pbtn dark small" disabled={draft.length < 3} onClick={() => { act({ type: 'zone', center: snap.zone.center, radius: snap.zone.radius, polygon: draft }); setDraft(null); }}>Finish</button>
                <button className="pbtn ghost small" onClick={() => setDraft(null)}>Cancel</button>
              </>
            ) : snap.zone.polygon ? (
              <>
                <span className="grow">Polygon · {snap.zone.polygon.length} points</span>
                <button className="pbtn soft small" onClick={() => setDraft([])}>Redraw</button>
                <button className="pbtn ghost small" onClick={() => act({ type: 'zone', center: snap.zone.center, radius: snap.zone.radius })}>Use a circle</button>
              </>
            ) : (
              <>
                <input type="range" min={300} max={15000} step={100} value={snap.zone.radius} aria-label="Zone radius"
                  onChange={(e) => act({ type: 'zone', center: snap.zone.center, radius: Number(e.target.value) })} />
                <span className="ctl-km">{km(snap.zone.radius)}</span>
                <span className="grow" />
                <button className={`pbtn ${moving ? 'dark' : 'soft'} small`} onClick={() => { setPlacing(null); setMoving(!moving); }}>{moving ? 'Click the map…' : 'Move'}</button>
                <button className="pbtn soft small" onClick={() => { setMoving(false); setDraft([]); }}>Draw polygon</button>
              </>
            )}
          </div>
        </section>

        <section className="ctl-card ctl-side">
          <div className="ctl-tabs" role="tablist" aria-label="Operation panels">
            {([['ask', 'Ask AI'], ['units', 'Units'], ['radio', 'Recordings'], ['channel', 'Channel'], ['places', 'Places'], ['radar', 'Radar']] as const).filter(([k]) => phones || k !== 'radar').map(([k, label]) => (
              <button key={k} role="tab" aria-selected={shownTab === k} className={shownTab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>
            ))}
          </div>
          <div className="ctl-scroll">
            {tab === 'radio' && <RadioFeed code={snap.code} />}
            {tab === 'channel' && <Channel snap={snap} now={now} act={act} phones={phones} />}
            {tab === 'places' && <Places snap={snap} act={act} onPlace={(name) => { setDraft(null); setMoving(false); setPlacing(name); }} onShow={(p) => setSpot({ at: p.at, name: p.name, key: Date.now(), guess: p.source === 'heard' })} />}
            {shownTab === 'ask' && <AskBox snap={snap} refresh={refresh} />}
            {shownTab === 'radar' && <Radar snap={snap} />}
            {tab === 'units' && (
              <div className="units">
                {snap.units.map((u) => {
                  const d = snap.dispatches.filter((x) => x.unitId === u.id && x.status !== 'done').pop();
                  const inc = d && snap.incidents.find((i) => i.id === d.incidentId);
                  return (
                    <div key={u.id} className="unit">
                      <span className="u-icon">{UNIT_ICON[u.kind]}</span>
                      <span className="u-name"><b>{u.name}</b><small>{inc ? `to ${placeName(inc)}` : UNIT_KIND[u.kind]}</small></span>
                      <span className={`status s-${u.status.replace(/ /g, '-')}`}>{u.status}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

/** What the AI would do next. The officer decides; a step that no longer applies is left out. */
function NextSteps({ snap, act, onShow }: { snap: Snapshot; act: Act; onShow: (i: Incident) => void }) {
  const steps = (snap.board?.next ?? []).flatMap((s) => {
    const inc = snap.incidents.find((i) => i.id === s.item && i.status === 'open' && !i.dupOf);
    const unit = snap.units.find((u) => u.id === s.unitId);
    const sent = inc && snap.dispatches.some((d) => d.incidentId === inc.id && d.status !== 'done');
    return inc && !(s.unitId && (unit?.status !== 'idle' || sent)) ? [{ ...s, inc, unit }] : [];
  });
  const open = (id: string | null) => snap.incidents.find((i) => i.id === id && i.status === 'open' && !i.dupOf);
  const risks = (snap.board?.risks ?? []).filter((r) => !r.item || open(r.item)); // gone once it is dealt with
  if (!steps.length && !risks.length) return null;
  return (
    <section className="next" aria-label="Suggested next steps">
      {steps.length > 0 && <h3>Suggested by AI</h3>}
      {steps.map((s, i) => (
        <div key={`${s.item}-${i}`}>{/* two teams may be suggested for one task */}
          <p><b>{s.inc.title}{s.inc.fields.landmark && !s.inc.title.includes(s.inc.fields.landmark) ? `, ${s.inc.fields.landmark}` : ''}</b> {s.why}</p>
          {s.unit && <button className="pbtn dark small" onClick={() => act({ type: 'dispatch', incidentId: s.item, unitId: s.unit!.id })}>Send {s.unit.name}</button>}
        </div>
      ))}
      {risks.length > 0 && <h3 className="risk">What could happen</h3>}
      {risks.map((r, i) => {
        const inc = open(r.item);
        return <div key={`${r.item}-${i}`} className="risk"><p>{r.what}</p>{inc && (inc.located || inc.fields.landmark) && <button className="c-where" onClick={() => onShow(inc)}>{inc.fields.landmark ?? 'Show'}</button>}</div>;
      })}
    </section>
  );
}

function Stat({ n, label, tone }: { n: number; label: string; tone?: string }) {
  return <div className={`ctl-stat ${tone ?? ''}`}><b>{n}</b><span>{label}</span></div>;
}

// ---------- radar: who is active, and where inside the zone ----------

function Radar({ snap }: { snap: Snapshot }) {
  const count = (role: string) => snap.members.filter((m) => m.role === role).length;
  const open = snap.incidents.filter((i) => i.status === 'open' && !i.dupOf);
  const c = snap.zone.center;
  const k = Math.cos((c.lat * Math.PI) / 180);
  // position inside the zone, as a fraction of its radius; anything outside sits on the rim
  const plot = (p: LatLng) => {
    let x = ((p.lng - c.lng) * 111_320 * k) / snap.zone.radius;
    let y = (-(p.lat - c.lat) * 110_540) / snap.zone.radius;
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    return { x: x * 96, y: y * 96, outside: d > 1 };
  };

  return (
    <>
      <div className="block-head" id="radar"><h2>Radar</h2><small>who is active inside the zone · range {km(snap.zone.radius)}</small></div>
      <div className="radar">
        <svg viewBox="-104 -104 208 208" role="img" aria-label="Radar of people and requests in the zone">
          {[32, 64, 96].map((r) => <circle key={r} className="r-ring" r={r} />)}
          <line className="r-ring" x1={-96} x2={96} /><line className="r-ring" y1={-96} y2={96} />
          {snap.sim?.running !== false && <path className="r-sweep" d="M0 0 L0 -96 A96 96 0 0 1 48 -83 Z" />}
          {open.map((i) => {
            const p = plot(i.loc);
            return (
              <circle key={i.id} className={`r-inc p${i.priority}`} cx={p.x} cy={p.y} r={6}>
                <title>{`P${i.priority} ${placeName(i)} — ${i.fields.needs.map((n) => needText(n, i.fields.qty[n], 'en')).join(', ') || 'no needs stated'}`}</title>
              </circle>
            );
          })}
          {snap.members.filter((m) => m.pos).map((m) => {
            const p = plot(m.pos!);
            return (
              <circle key={m.name} className={`r-dot ${m.role}`} cx={p.x} cy={p.y} r={3.4} opacity={p.outside ? 0.45 : 1}>
                <title>{`${m.name} (${ROLE_NAME[m.role]})`}</title>
              </circle>
            );
          })}
        </svg>
        <div className="r-stats">
          <div className="r-stat"><i className="dot person" /><b>{count('responder')}</b><span>Rescuers active</span></div>
          <div className="r-stat"><i className="dot volunteer" /><b>{count('volunteer')}</b><span>Volunteers joined</span></div>
          <div className="r-stat"><i className="dot victim" /><b>{count('victim')}</b><span>Residents asking for help</span></div>
          <div className="r-stat"><i className="sq" /><b>{snap.units.filter((u) => u.status !== 'idle').length}/{snap.units.length}</b><span>Units on a task</span></div>
          <div className="r-stat"><i className="dot p1" /><b>{open.length}</b><span>Open requests</span></div>
          <small>Hover a dot on the radar or a pin on the map to see who it is and what they asked for.</small>
        </div>
      </div>
    </>
  );
}

const ROLE_NAME = { responder: 'Responder', volunteer: 'Volunteer', victim: 'Resident', officer: 'Command', system: 'System' } as const;

function ReportLine({ r, now }: { r: Report; now: number }) {
  return (
    <li>
      <span className="lang">{r.lang}</span>
      <span>
        <b>{r.from}</b> <span className={`role ${r.role}`}>{ROLE_NAME[r.role]}</span> “{r.transcript}”
        {r.english && <span className="en"> = {r.english}</span>}
        {r.corrections.map((x, i) => <em key={i}> · corrected: “{x}”</em>)}
        <small> {ago(r.at, now)}{r.gps ? ` · GPS ${r.gps.lat.toFixed(4)}, ${r.gps.lng.toFixed(4)}` : ''}</small>
      </span>
    </li>
  );
}

// which kinds of unit suit which needs
const SUITS: Record<UnitKind, Need[]> = {
  ambulance: ['ambulance', 'medical', 'stretcher', 'oxygen'],
  boat: ['boat', 'rescue'],
  airlift: ['airlift'],
  fire: ['fire'],
  supply: ['repair', 'food', 'water', 'blankets', 'medicine', 'oxygen', 'shelter', 'wheelchair'],
  team: ['security', 'crowd', 'rescue', 'wheelchair', 'stretcher', 'medical', 'medicine'],
};
const dist = (a: Unit, i: Incident) => Math.hypot(a.pos.lat - i.loc.lat, a.pos.lng - i.loc.lng);

type Act = (a: Record<string, unknown>) => void;

// ---------- places ----------

const SOURCE: Record<Snapshot['places'][number]['source'], string> = { scenario: 'Set up with the operation', map: 'From the map', officer: 'Set by you', heard: 'Heard on the radio, position approximate' };
const LOOKING: Record<Snapshot['mapPlaces'], string> = {
  none: '', looking: 'Looking on the map…', found: '', empty: 'The map has no named places in this zone. Places are added as people say them.',
  failed: 'The map service did not answer. Places are added as people say them; try again later.',
};

function Places({ snap, act, onPlace, onShow }: { snap: Snapshot; act: Act; onPlace: (name: string) => void; onShow: (p: Snapshot['places'][number]) => void }) {
  const [name, setName] = useState('');
  const order = { heard: 0, officer: 1, scenario: 2, map: 3 };
  return (
    <>
      <form className="say" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onPlace(name.trim()); setName(''); }}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Gate A, Main stage, Pump 3…" aria-label="Name of a place" />
        <button className="pbtn dark small" disabled={!name.trim()}>Add on map</button>
      </form>
      <div className="row pl-find">
        <button className="pbtn soft small" disabled={snap.mapPlaces === 'looking'} onClick={() => act({ type: 'findPlaces' })}>Find places on the map</button>
        <small role="status">{LOOKING[snap.mapPlaces]}</small>
      </div>
      {snap.places.length === 0 && <p className="empty">No places yet. Say &ldquo;Gate A&rdquo; on the radio and it appears here.</p>}
      {[...snap.places].sort((a, b) => order[a.source] - order[b.source] || a.name.localeCompare(b.name)).map((p) => (
        <div key={p.name} className="unit">
          <span className="u-name"><button className="c-where" title="Show on the map" onClick={() => onShow(p)}>{p.name}</button><small>{p.kind ? `${p.kind[0].toUpperCase()}${p.kind.slice(1)}. ` : ''}{SOURCE[p.source]}</small></span>
          <button className={`pbtn ${p.source === 'heard' ? 'dark' : 'ghost'} small`} onClick={() => onPlace(p.name)}>{p.source === 'heard' ? 'Set position' : 'Move'}</button>
          <button className="pbtn ghost small" aria-label={`Remove ${p.name}`} onClick={() => act({ type: 'removePlace', name: p.name })}>Remove</button>
        </div>
      ))}
    </>
  );
}

function ResolvedCard({ inc, now, act }: { inc: Incident; now: number; act: Act }) {
  const end = inc.updates.findLast((u) => u.kind === 'resolved');
  return (
    <article className="card done">
      <div className="row">
        <span className="badge ok">Resolved</span>
        <h3>{inc.title}</h3>
        <span className="grow" />
        {end && <small>{ago(end.at, now)}</small>}
      </div>
      <p className="c-place">{placeName(inc)}{end && <span>resolved in {clock(end.at - inc.createdAt)}</span>}</p>
      {end && <p className="c-last"><b>{end.from}</b> {end.english ?? end.text}</p>}
      <div className="row dispatch">
        <span className="grow" />
        <button className="pbtn soft small" onClick={() => act({ type: 'reopen', incidentId: inc.id })}>Reopen</button>
      </div>
    </article>
  );
}

/** "Asked 3 times: Channel 1, Radio 3 ×2; Channel 5" */
const askedBy = (reports: Report[]) => {
  const by = new Map<string, number>();
  for (const r of reports) by.set(r.from, (by.get(r.from) ?? 0) + 1);
  return `Asked ${reports.length} times: ${[...by].map(([who, n]) => (n > 1 ? `${who} ×${n}` : who)).join('; ')}`;
};

function IncidentCard({ inc, snap, now, act, watch, onShow, onPlace }: { inc: Incident; snap: Snapshot; now: number; act: Act; watch?: Watch; onShow: () => void; onPlace?: () => void }) {
  const age = now - inc.createdAt;
  const limit = snap.quietAfterSec * 1000;
  const waiting = watch ? '' : age >= 2 * limit ? ' bad' : age >= limit ? ' warn' : '';
  const f = inc.fields;
  const reports = snap.reports.filter((r) => r.incidentId === inc.id);
  const dups = snap.incidents.filter((i) => i.dupOf === inc.id);
  const last = inc.updates.at(-1);
  const here = snap.dispatches.filter((d) => d.incidentId === inc.id);
  const unitName = (id: string) => snap.units.find((u) => u.id === id)?.name ?? id;

  // free units, best match for the needs first, then nearest
  const fits = (u: Unit) => (f.needs.some((n) => u.name.toLowerCase().includes(n)) ? -1 : SUITS[u.kind].some((n) => f.needs.includes(n)) ? 0 : 1);
  const free = snap.units.filter((u) => u.status === 'idle').sort((a, b) => fits(a) - fits(b) || dist(a, inc) - dist(b, inc));
  const [unitId, setUnitId] = useState('');
  const pick = free.some((u) => u.id === unitId) ? unitId : free[0]?.id ?? '';

  return (
    <article className={`card p${inc.priority}${watch?.late ? ' late' : ''}`}>
      <div className="row">
        <span className={`badge p${inc.priority}`}>P{inc.priority}</span>
        <h3>{inc.title}</h3>
        {reports.length > 1 && <span className="c-times" title={askedBy(reports)}>×{reports.length}</span>}
        <span className="grow" />
        <time className={`c-age${waiting}`} title={watch ? 'Since it was asked for' : 'Waiting, nobody is on it yet'}>{clock(age)}</time>
      </div>
      <p className="c-place">
        {inc.located || inc.fields.landmark ? <button className="c-where" title="Show on the map" onClick={onShow}>{placeName(inc)}</button> : placeName(inc)}
        {inc.fields.heardAs && <small title="The words only sounded like this place. Check before sending anyone.">heard as &ldquo;{inc.fields.heardAs}&rdquo;</small>}
        {inc.warning && <span className="chip c-warn">Warning</span>}
        {inProgress(inc, snap) && <span className="chip c-active">In progress</span>}
        {onPlace && <button className="c-set" onClick={onPlace}>Approximate, set position</button>}
      </p>
      {last && <p className="c-last"><b>{last.from}</b> {last.english ?? last.text} <small>{ago(last.at, now)}</small></p>}
      {watch && (
        <div className={`c-watch${watch.late ? ' late' : ''}`}>
          <span>{watch.late ? 'No word from' : 'Last word from'} <b>{watch.who}</b> {watch.late ? 'for' : ''} <time>{clock(watch.silentMs)}</time>{watch.late ? '' : ' ago'}</span>
          <button onClick={() => act({ type: 'heardFrom', incidentId: inc.id })}>Heard from them</button>
          <progress max={limit} value={Math.min(limit, watch.silentMs)} aria-label="Time until the alert" />
        </div>
      )}
      {inc.maybe && (
        <div className="c-maybe">
          <p><b>Is this one over?</b> {inc.maybe.from}: &ldquo;{inc.maybe.text}&rdquo;</p>
          <button className="pbtn dark small" onClick={() => act({ type: 'resolve', incidentId: inc.id })}>Yes, resolved</button>
          <button className="pbtn soft small" onClick={() => act({ type: 'notOver', incidentId: inc.id })}>No</button>
        </div>
      )}
      <div className="chips">
        {f.people != null && <span className="chip">{f.people} people</span>}
        {f.families != null && <span className="chip">{f.families} families</span>}
        {f.critical != null && <span className="chip u-critical">{f.critical} critical</span>}
        <span className={`chip u-${f.urgency}`}>{f.urgency}</span>
        {f.needs.map((n) => <span key={n} className="chip need">{needText(n, f.qty[n], 'en')}</span>)}
        {f.blocked.map((b) => <span key={b} className="chip blk">Blocked: {b}</span>)}
      </div>

      <details className="orig">
        <summary>Original reports ({reports.length})</summary>
        <ul>{reports.map((r) => <ReportLine key={r.id} r={r} now={now} />)}</ul>
      </details>

      {dups.length > 0 && (
        <div className="dups">
          <div className="dups-h">Also reported by {dups.length} more. Same thing?</div>
          {dups.map((d) => (
            <div key={d.id} className="dup">
              <ul>{snap.reports.filter((r) => r.incidentId === d.id).map((r) => <ReportLine key={r.id} r={r} now={now} />)}</ul>
              <div className="dup-btns">
                <button className="pbtn dark small" onClick={() => act({ type: 'merge', incidentId: d.id })}>Merge</button>
                <button className="pbtn soft small" onClick={() => act({ type: 'separate', incidentId: d.id })}>Keep separate</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="row dispatch">
        {here.map((d) => (
          <span key={d.id} className={`status s-${d.status.replace(/ /g, '-')}`}>{unitName(d.unitId)}: {d.status}</span>
        ))}
        <span className="grow" />
        {free.length > 0 ? (
          <>
            <select value={pick} onChange={(e) => setUnitId(e.target.value)} aria-label="Unit to dispatch">
              {free.map((u) => <option key={u.id} value={u.id}>{u.name}{fits(u) < 1 ? ' (good match)' : ''}</option>)}
            </select>
            <button className="pbtn dark small" onClick={() => act({ type: 'dispatch', incidentId: inc.id, unitId: pick })}>Dispatch</button>
          </>
        ) : (
          <small>All units busy</small>
        )}
        <button className="pbtn soft small" title="Close this incident" onClick={() => act({ type: 'resolve', incidentId: inc.id })}>Resolve</button>
      </div>
      <FoHospital inc={inc} />
    </article>
  );
}

// ---------- Fo: phone the hospital (only after the officer approves) ----------

function FoHospital({ inc }: { inc: Incident }) {
  const f = inc.fields;
  const [cfg, setCfg] = useState<{ configured: boolean } | null>(null);
  const [step, setStep] = useState<'idle' | 'confirm' | 'calling' | 'done'>('idle');
  const [out, setOut] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { fetch('/api/fo').then((r) => r.json()).then(setCfg).catch(() => setCfg({ configured: false })); }, []);
  const brief = `${f.people ? f.people + ' people, ' : ''}${f.landmark || 'location unknown'}${f.critical ? `, ${f.critical} critical` : ''}. Needs: ${f.needs.join(', ') || 'none stated'}.`;

  const call = async () => {
    setStep('calling');
    const r = await fetch('/api/fo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ approved: true, brief }) });
    const j = await r.json().catch(() => ({}));
    setOut({ ok: r.ok && j.status === 'complete', text: j.error ?? j.reply ?? 'No answer.' });
    setStep('done');
  };

  if (!cfg) return null;
  return (
    <div className="fo">
      {step === 'idle' && (
        <button className="pbtn soft small" onClick={() => setStep('confirm')} title="Ask Fo to phone the demo hospital">Ask Fo to call the hospital</button>
      )}
      {step === 'confirm' && (
        <div className="fo-box">
          <p><b>Approve this call?</b> Fo, the Voice OS agent, will phone the consenting demo hospital operator and read:</p>
          <p className="fo-brief">{brief}</p>
          {!cfg.configured && <p className="fo-warn">Fo is not connected on this server, so no call can be placed.</p>}
          <div>
            <button className="pbtn dark small" disabled={!cfg.configured} onClick={call}>Approve and call</button>
            <button className="pbtn soft small" onClick={() => setStep('idle')}>Cancel</button>
          </div>
        </div>
      )}
      {step === 'calling' && <small>Fo is calling… this can take a minute.</small>}
      {step === 'done' && out && (
        <div className={`fo-box ${out.ok ? '' : 'bad'}`}>
          <p><b>{out.ok ? 'Fo finished the call' : 'The call did not complete'}</b></p>
          <p className="fo-brief">{out.text}</p>
          <button className="pbtn soft small" onClick={() => { setStep('idle'); setOut(null); }}>Close</button>
        </div>
      )}
    </div>
  );
}

// ---------- channel ----------

const KIND_NAME: Record<Message['kind'], string> = { report: 'Report', talk: 'Talk', ack: 'Status', dispatch: 'Dispatch' };

function Channel({ snap, now, act, phones }: { snap: Snapshot; now: number; act: (a: Record<string, unknown>) => void; phones: boolean }) {
  const [text, setText] = useState('');
  const [hearing, setHearing] = useState(false);
  const session = useRef<Listening | null>(null);
  const [canListen, setCanListen] = useState(false);
  useEffect(() => setCanListen(sttSupported()), []);

  const send = (t: string) => {
    if (t.trim()) act({ type: 'broadcast', text: t.trim(), lang: 'en' });
    setText('');
  };
  const holdStart = () => {
    setHearing(true);
    session.current = listen('en', { hold: true, onInterim: setText, onDone: (t) => { setHearing(false); send(t); } });
  };

  return (
    <>
      <div className="block-head" id="channel"><h2>Channel</h2><small>everything said in this operation{phones && ` · ${snap.members.length} people`}</small></div>
      {phones && <form className="say" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Message all phones from Command…" aria-label="Message to all phones" />
        {canListen && (
          <button type="button" className={`pbtn small ${hearing ? 'dark' : 'soft'}`} onPointerDown={holdStart} onPointerUp={() => session.current?.stop()}>Hold to speak</button>
        )}
        <button className="pbtn dark small">Send</button>
      </form>}
      <div className="feed">
        {snap.messages.length === 0 && <p className="empty">Nothing said yet.</p>}
        {[...snap.messages].reverse().map((m) => (
          <div key={m.id} className={`msg r-${m.role}`}>
            <span className={`k k-${m.kind}`}>{KIND_NAME[m.kind]}</span>
            <div>
              <b>{m.from}</b> <small>{ago(m.at, now)}{m.simulated ? ' · simulated' : ''}</small>
              <p>{m.text}</p>
              {m.english && <p className="en">{m.english}</p>}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
