'use client';
// Build your own voice agent: name it, say who talks to it and how, what it may
// do (always with a person's approval), and see a live preview of its dashboard.
// Saved in this browser; the generated config and SDK snippet are ready to use.
import { useMemo, useState } from 'react';
import { Icon } from './Icons';

export type MyAgent = { id: string; name: string; color: string; who: string; channels: string[]; langs: string[]; units: string; approver: string; actions: string[] };

const TEMPLATES: (Omit<MyAgent, 'id'> & { label: string; sample: string; title: string })[] = [
  { label: 'Hackathon / event', name: 'HackathonOS', color: '#7c3aed', who: 'Volunteers and organisers at the venue', channels: ['Walkie-talkie', 'WhatsApp'], langs: ['English', 'Hindi'], units: 'Volunteers, Medical desk, Security, Food', approver: 'Lead organiser', actions: ['Call a hospital or ambulance', 'Call volunteers', 'Notify a team on WhatsApp'], sample: 'हॉल B में कोई बेहोश हो गया है, जल्दी मदद चाहिए!', title: 'Hall B · participant fainted' },
  { label: 'Hospital ward', name: 'WardOS', color: '#0e7490', who: 'Nurses and doctors on the ward', channels: ['Phone call', 'Walkie-talkie'], langs: ['English', 'Tamil'], units: 'Nurses, Porters, ICU, Pharmacy', approver: 'Charge nurse', actions: ['Call a hospital or ambulance', 'Page a doctor', 'Notify a team on WhatsApp'], sample: 'Bed 12 needs oxygen and a porter to radiology.', title: 'Bed 12 · oxygen + porter' },
  { label: 'Warehouse', name: 'WarehouseOS', color: '#b45309', who: 'Forklift drivers and floor staff', channels: ['Walkie-talkie'], langs: ['Hindi', 'English'], units: 'Forklifts, Safety, Dock A, Dock B', approver: 'Shift supervisor', actions: ['Call a hospital or ambulance', 'Dispatch a unit', 'Log an incident'], sample: 'Aisle 7 me pallet gira, ek worker ko chot lagi hai.', title: 'Aisle 7 · worker injured' },
];
const CHANNELS = ['Walkie-talkie', 'Phone call', 'WhatsApp', 'Telegram', 'Web app'];
const LANGS = ['English', 'Hindi', 'Telugu', 'Tamil', 'Kannada', 'Marathi', 'Bengali'];
const ACTIONS = ['Call a hospital or ambulance', 'Call volunteers', 'Dispatch a unit', 'Page a doctor', 'Notify a team on WhatsApp', 'Log an incident'];
const COLORS = ['#7c3aed', '#0e7490', '#b45309', '#c2410c', '#1d4ed8', '#15803d'];

const Chips = ({ all, on, set }: { all: string[]; on: string[]; set: (v: string[]) => void }) => (
  <div className="ca-chips">{all.map((x) => <button type="button" key={x} className={on.includes(x) ? 'on' : ''} onClick={() => set(on.includes(x) ? on.filter((y) => y !== x) : [...on, x])}>{on.includes(x) ? '✓ ' : ''}{x}</button>)}</div>
);

export default function CreateAgent({ onSave, apiKey, origin }: { onSave: (a: MyAgent) => void; apiKey: string; origin: string }) {
  const [t, setT] = useState(0);
  const tpl = TEMPLATES[t];
  const [a, setA] = useState<MyAgent>({ id: '', ...tpl });
  const [saved, setSaved] = useState(false);
  const up = (p: Partial<MyAgent>) => { setA({ ...a, ...p }); setSaved(false); };
  const pick = (i: number) => { setT(i); const { label: _l, sample: _s, title: _ti, ...rest } = TEMPLATES[i]; setA({ id: '', ...rest }); setSaved(false); };
  const slug = a.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my-agent';
  const units = a.units.split(',').map((u) => u.trim()).filter(Boolean);

  const config = useMemo(() => JSON.stringify({ slug, name: a.name, who: a.who, channels: a.channels, languages: a.langs, units, approver: a.approver, actions: a.actions, approval: 'required' }, null, 2), [a, slug, units]);
  const sdk = `import { VoiceLinkOS } from '@voicelinkos/sdk';

const vos = new VoiceLinkOS({ apiKey: '${apiKey.slice(0, 10)}…', baseUrl: '${origin}' });

// a ${a.channels[0]?.toLowerCase() ?? 'voice'} report comes in
await vos.report('${slug.toUpperCase().slice(0, 6)}', ${JSON.stringify(tpl.sample)}, '${units[0] ?? 'Team'}');

// ${a.approver} approves, then the agent makes the call
const [top] = await vos.incidents('${slug.toUpperCase().slice(0, 6)}');`;

  return (
    <div className="ca">
      <div className="ca-form">
        <div className="ca-card">
          <h3>Start from a template</h3>
          <div className="ca-tpl">{TEMPLATES.map((x, i) => <button type="button" key={x.label} className={i === t ? 'on' : ''} onClick={() => pick(i)} style={{ ['--ac' as string]: x.color }}><Icon name="agent" size={16} />{x.label}</button>)}</div>
        </div>
        <div className="ca-card">
          <h3>Identity</h3>
          <label>Name<input value={a.name} onChange={(e) => up({ name: e.target.value })} /></label>
          <label>Who talks to it<input value={a.who} onChange={(e) => up({ who: e.target.value })} /></label>
          <label>Colour</label>
          <div className="ca-colors">{COLORS.map((c) => <button type="button" key={c} aria-label={c} className={a.color === c ? 'on' : ''} style={{ background: c }} onClick={() => up({ color: c })} />)}</div>
        </div>
        <div className="ca-card">
          <h3>How they talk</h3>
          <label>Channels</label><Chips all={CHANNELS} on={a.channels} set={(v) => up({ channels: v })} />
          <label>Languages</label><Chips all={LANGS} on={a.langs} set={(v) => up({ langs: v })} />
        </div>
        <div className="ca-card">
          <h3>Teams and approval</h3>
          <label>Units or teams (comma separated)<input value={a.units} onChange={(e) => up({ units: e.target.value })} /></label>
          <label>Who approves<input value={a.approver} onChange={(e) => up({ approver: e.target.value })} /></label>
          <label>What the agent may do, after approval</label><Chips all={ACTIONS} on={a.actions} set={(v) => up({ actions: v })} />
          <p className="ca-lock"><Icon name="key" size={15} />The agent never acts on its own: {a.approver || 'a person'} approves every call and dispatch.</p>
        </div>
        <button className="ca-save" onClick={() => { onSave({ ...a, id: a.id || slug }); setA({ ...a, id: a.id || slug }); setSaved(true); }}>{saved ? '✓ Saved to your agents' : `Create ${a.name || 'agent'}`}</button>
      </div>

      <div className="ca-preview">
        <p className="ca-pre-h">Live preview</p>
        <div className="ca-win" style={{ ['--ac' as string]: a.color }}>
          <div className="ca-win-bar"><i /><i /><i /><span>{a.name || 'Your agent'} · Needs approval</span></div>
          <div className="ca-win-body">
            <div className="ca-app-h"><span className="ca-tile"><Icon name="agent" size={20} /></span><div><b>{a.name || 'Your agent'}</b><small>{a.who}</small></div></div>
            <div className="ca-tags">{a.channels.map((c) => <span key={c}>{c}</span>)}{a.langs.map((l) => <span key={l} className="l">{l}</span>)}</div>
            <div className="ca-inc">
              <div className="ca-inc-h"><span>From {units[0] ?? 'a team'} · {a.langs[1] ?? a.langs[0] ?? 'voice'}</span><em>P1</em></div>
              <p className="ca-said">“{tpl.sample}”</p>
              <b>{tpl.title}</b>
              <div className="ca-act">{a.actions.slice(0, 2).map((x) => <button key={x} tabIndex={-1}>Approve: {x}</button>)}</div>
            </div>
            <div className="ca-units">{units.map((u) => <span key={u}><i />{u}</span>)}</div>
          </div>
        </div>
        <div className="cs-code"><pre>{config}</pre></div>
        <div className="cs-code"><pre>{sdk}</pre></div>
      </div>
    </div>
  );
}
