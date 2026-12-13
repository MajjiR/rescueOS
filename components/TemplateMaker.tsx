'use client';
// Make a template by naming the work. The AI suggests teams and widgets, you change them and save.
import { useState } from 'react';
import TemplatePreview from '@/components/TemplatePreview';
import type { MyTemplate, WidgetSpec } from '@/lib/types';
import './template-maker.css';

type Draft = Omit<MyTemplate, 'id'>;
const KIND: Record<WidgetSpec['kind'], string> = { levels: 'Levels', board: 'Status', trend: 'One number over time' };

async function post<T>(body: unknown): Promise<T | null> {
  return fetch('/api/templates', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
}

export const removeTemplate = (id: string) => post<{ ok: boolean }>({ remove: id });

export default function TemplateMaker({ saved }: { saved: (t: MyTemplate) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [plain, setPlain] = useState(false);
  const [t, setT] = useState<Draft | null>(null);
  const [preview, setPreview] = useState(false);

  const design = async () => {
    if (!text.trim()) return;
    setBusy(true); setError('');
    const r = await post<{ template: Draft; by: string }>({ text });
    setBusy(false);
    if (!r) return setError('That did not work. Try again.');
    setPlain(r.by === 'plain');
    setT(r.template);
  };
  const save = async () => {
    if (!t) return;
    setBusy(true); setError('');
    const kept = await post<MyTemplate>({ save: { ...t, units: t.units.filter((u) => u.name.trim()) } });
    setBusy(false);
    if (!kept) return setError('A template needs a name, at least one team and at least one widget.');
    setT(null); setText('');
    saved(kept);
  };
  const widget = (i: number, change: Partial<WidgetSpec>) => setT((c) => c && { ...c, widgets: c.widgets.map((w, k) => (k === i ? { ...w, ...change } : w)) });

  if (!t) return (
    <form className="tm-ask" onSubmit={(e) => { e.preventDefault(); void design(); }}>
      <label htmlFor="tm-text">Make your own template</label>
      <div>
        <input id="tm-text" value={text} maxLength={400} onChange={(e) => setText(e.target.value)} placeholder="Power level management for a campus: generators, UPS and diesel" />
        <button className="pbtn dark" disabled={busy || !text.trim()}>{busy ? 'Designing…' : 'Design it'}</button>
      </div>
      {error && <p className="warn">{error}</p>}
    </form>
  );

  return (
    <section className="tm" aria-label="New template">
      <div className="tm-head">
        <input className="tm-title" value={t.title} maxLength={50} aria-label="Name of the template" onChange={(e) => setT({ ...t, title: e.target.value })} />
        <button className="pbtn soft" onClick={() => setT(null)}>Cancel</button>
        <button className="pbtn soft" onClick={() => setPreview(true)}>Preview</button>
        <button className="pbtn dark" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save template'}</button>
      </div>
      <p>{plain ? 'The AI is not available, so this is a plain start. Change it to fit your work.' : t.brief}</p>
      {error && <p className="warn">{error}</p>}
      {preview && <TemplatePreview t={t} close={() => setPreview(false)} />}

      <h3>Widgets <small>They start empty and fill from what people say.</small></h3>
      <div className="tm-widgets">
        {t.widgets.map((w, i) => (
          <article key={i}>
            <header><small>{KIND[w.kind]}</small><button aria-label={`Remove ${w.title}`} onClick={() => setT({ ...t, widgets: t.widgets.filter((_, k) => k !== i) })}>Remove</button></header>
            <input value={w.title} maxLength={40} aria-label="Name of the widget" onChange={(e) => widget(i, { title: e.target.value })} />
            {w.say && <p>&ldquo;{w.say}&rdquo;</p>}
            {w.kind !== 'board' && (
              <div className="tm-limit">
                <select value={w.bad} aria-label="Alert when" onChange={(e) => widget(i, { bad: e.target.value as WidgetSpec['bad'] })}>
                  <option value="above">Alert above</option><option value="below">Alert below</option>
                </select>
                <input type="number" step="any" value={w.limit ?? ''} placeholder="none" aria-label="Limit" onChange={(e) => widget(i, { limit: e.target.value === '' ? null : Number(e.target.value) })} />
                <input value={w.unit ?? ''} maxLength={12} placeholder="unit" aria-label="Unit" onChange={(e) => widget(i, { unit: e.target.value || null })} />
              </div>
            )}
          </article>
        ))}
        {t.widgets.length < 6 && (
          <button className="tm-add" onClick={() => setT({ ...t, widgets: [...t.widgets, { title: 'New status', kind: 'board', about: '', say: '', unit: null, limit: null, bad: 'above', names: [] }] })}>Add a status widget</button>
        )}
      </div>

      <h3>Teams</h3>
      <div className="tm-teams">
        {t.units.map((u, i) => (
          <span key={i}>
            <input value={u.name} maxLength={40} aria-label="Name of the team" size={Math.max(8, u.name.length)} onChange={(e) => setT({ ...t, units: t.units.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} />
            <button aria-label={`Remove ${u.name}`} onClick={() => setT({ ...t, units: t.units.filter((_, k) => k !== i) })}>×</button>
          </span>
        ))}
        {t.units.length < 10 && <button className="pbtn soft small" onClick={() => setT({ ...t, units: [...t.units, { name: `Team ${t.units.length + 1}`, kind: 'team' }] })}>Add a team</button>}
      </div>
    </section>
  );
}
