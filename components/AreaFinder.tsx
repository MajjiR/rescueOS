'use client';
// Type where the operation is; the app finds it on the map and draws the zone.
// What the sentence did not say is asked, one question at a time. Nothing starts until the officer does.
import { useEffect, useRef, useState } from 'react';
import type { FoundPlace, PlaceAnswer } from '@/lib/place-search';
import { SCENARIOS } from '@/lib/scenarios';
import type { LatLng, ScenarioId } from '@/lib/types';
import './area.css';

export type Area = { name?: string; scenarioId?: ScenarioId; center?: LatLng; radius?: number; outline?: LatLng[] | null };

const SIZES = [500, 1000, 2000, 5000];
const km = (m: number) => (m >= 1000 ? `${m / 1000} km` : `${m} m`);

export default function AreaFinder({ first, set }: { first: string; set: (a: Area) => void }) {
  const [text, setText] = useState(first);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState<PlaceAnswer | null>(null);
  const [place, setPlace] = useState<FoundPlace | null>(null);
  const [kind, setKind] = useState<ScenarioId | null>(null);
  const [cover, setCover] = useState<'outline' | number | null>(null);
  const [more, setMore] = useState('');
  const asked = useRef(0);

  const choose = (p: FoundPlace, radius: number | null) => {
    setPlace(p);
    const how = radius ?? (p.outline ? 'outline' : null);
    setCover(how);
    set({ center: p.center, radius: typeof how === 'number' ? how : 1000, outline: how === 'outline' ? p.outline : null });
  };

  const find = async (words: string) => {
    if (!words.trim()) return;
    const n = ++asked.current;
    setBusy(true); setError(''); setAnswer(null); setPlace(null); setKind(null); setCover(null); setMore('');
    const got = (await fetch('/api/place', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: words }) })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null)) as PlaceAnswer | null;
    if (n !== asked.current) return; // a newer search is running
    setBusy(false);
    if (!got) return setError('The search did not work. Try again, or click the map.');
    setAnswer(got);
    setKind(got.scenarioId);
    set({ ...(got.name && { name: got.name }), ...(got.scenarioId && { scenarioId: got.scenarioId }) });
    if (got.places.length === 1 && got.exact) choose(got.places[0], got.radius);
  };

  // what was typed on the start screen is looked up straight away
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !first.trim()) return;
    started.current = true;
    void find(first);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ask = !answer ? null : !answer.places.length ? 'where' : !place ? 'which' : !kind ? 'kind' : cover === null ? 'size' : 'done';
  const title = kind && SCENARIOS.find((s) => s.id === kind)?.title;

  return (
    <div className="area">
      <form onSubmit={(e) => { e.preventDefault(); void find(text); }}>
        <label htmlFor="area-text">Where is it, and what is happening?</label>
        <textarea id="area-text" rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void find(text); } }}
          placeholder="Crowd control at Cubbon Park, Bengaluru, 1 km around" />
        <button className="pbtn dark small" disabled={busy || !text.trim()}>{busy ? 'Looking on the map…' : 'Find it'}</button>
      </form>

      <div aria-live="polite">
        {error && <p className="warn">{error}</p>}

        {ask === 'where' && answer && (
          <form className="area-q" onSubmit={(e) => { e.preventDefault(); if (!more.trim()) return; const t = `${text.trim()}, ${more.trim()}`; setText(t); void find(t); }}>
            <b>{answer.mapDown ? 'The map search is not answering' : answer.searches.length ? `“${answer.searches[0]}” is not on the map. What is it near?` : 'Which place is it, and in which city?'}</b>
            <input value={more} onChange={(e) => setMore(e.target.value)} placeholder="Area or landmark, and city" aria-label="Area or landmark, and city" />
            <div className="area-opts"><button className="pbtn soft small" disabled={!more.trim()}>Look again</button></div>
            <small>Or click the map yourself.</small>
          </form>
        )}

        {ask === 'which' && answer && (
          <div className="area-q">
            <b>{answer.exact ? 'Which one do you mean?' : `“${answer.searches[0]}” is not on the map. Is it one of these?`}</b>
            <div className="area-places">
              {answer.places.map((p, i) => <button type="button" key={i} onClick={() => choose(p, answer.radius)}><span>{p.name}</span><small>{p.where}</small></button>)}
            </div>
          </div>
        )}

        {ask === 'kind' && (
          <div className="area-q">
            <b>What is happening there?</b>
            <div className="area-opts">
              {SCENARIOS.map((s) => <button type="button" key={s.id} className="pbtn soft small" onClick={() => { setKind(s.id); set({ scenarioId: s.id }); }}>{s.title}</button>)}
            </div>
          </div>
        )}

        {(ask === 'size' || ask === 'done') && place && (
          <div className="area-q">
            <b>{ask === 'size' ? 'How far from the centre should it reach?' : `${title} at ${place.name}`}</b>
            <div className="area-opts">
              {[...(place.outline ? ['outline' as const] : []), ...new Set([...SIZES, ...(typeof cover === 'number' ? [cover] : [])])].map((s) => (
                <button type="button" key={s} aria-pressed={cover === s} className={`pbtn small ${cover === s ? 'dark' : 'soft'}`}
                  onClick={() => { setCover(s); set(s === 'outline' ? { outline: place.outline } : { center: place.center, radius: s, outline: null }); }}>
                  {s === 'outline' ? 'Its real outline' : km(s)}
                </button>
              ))}
            </div>
            {ask === 'done' && <small>The zone is drawn on the map. Check it, then press <b>Create zone and start</b>.</small>}
            {answer!.places.length > 1 && <button type="button" className="area-back" onClick={() => setPlace(null)}>Not this place</button>}
          </div>
        )}
      </div>
    </div>
  );
}
