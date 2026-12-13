'use client';
// An agentic run, shown step by step. Every step is a real call to the VoiceLink OS
// MCP endpoint through @voicelinkos/sdk; nothing is mocked.
import { useState } from 'react';
import { VoiceLinkOS } from '@voicelinkos/sdk';

type Step = { title: string; tool: string; state: 'wait' | 'run' | 'ok' | 'bad'; out?: string; ms?: number };

const short = (v: unknown) => { const s = typeof v === 'string' ? v : JSON.stringify(v); return s.length > 160 ? s.slice(0, 157) + '…' : s; };

export default function AgentRun({ apiKey, origin, agent }: { apiKey: string; origin: string; agent: string }) {
  const [steps, setSteps] = useState<Step[]>([]);
  const [running, setRunning] = useState(false);
  const [answer, setAnswer] = useState('');

  const run = async () => {
    const vos = new VoiceLinkOS({ apiKey, baseUrl: origin });
    const plan: Step[] = [
      { title: 'Connect and discover tools', tool: 'tools/list', state: 'wait' },
      { title: 'See which agent apps exist', tool: 'list_apps', state: 'wait' },
      { title: 'Find live operations', tool: 'list_operations', state: 'wait' },
      { title: 'Read the most urgent incidents', tool: 'get_incidents', state: 'wait' },
    ];
    setSteps(plan); setRunning(true); setAnswer('');
    const set = (i: number, s: Partial<Step>) => setSteps((cur) => cur.map((x, k) => (k === i ? { ...x, ...s } : x)));
    const step = async <T,>(i: number, f: () => Promise<T>, show: (v: T) => string) => {
      set(i, { state: 'run' });
      const t = performance.now();
      await new Promise((r) => setTimeout(r, 350)); // so each step is visible
      try { const v = await f(); set(i, { state: 'ok', out: show(v), ms: Math.round(performance.now() - t) }); return v; }
      catch (e) { set(i, { state: 'bad', out: e instanceof Error ? e.message : String(e) }); throw e; }
    };
    try {
      const t = await step(0, () => vos.tools(), (v) => v.tools.map((x) => x.name).join(', '));
      void t;
      await step(1, () => vos.apps(), (v) => v.map((a) => a.name).join(', '));
      const ops = await step(2, () => vos.operations(), (v) => (v.length ? v.map((o) => `${o.code} · ${o.name}`).join(', ') : 'No live operations'));
      if (!ops.length) { set(3, { state: 'ok', out: 'Skipped: start an operation in RescueOS first.' }); setAnswer('Connected. There are no live operations yet. Start one in RescueOS and run again.'); return; }
      const inc = await step(3, () => vos.incidents(ops[0].code), (v) => short(v.slice(0, 3)));
      const top = inc[0];
      setAnswer(top ? `${ops[0].name} has ${inc.length} open incident${inc.length === 1 ? '' : 's'}. The most urgent is ${top.priority} at ${top.place ?? 'an unnamed place'}${top.people ? `, ${top.people} people` : ''}${top.needs.length ? `, needing ${top.needs.join(', ')}` : ''}. An officer must approve any dispatch.` : `${ops[0].name} has no open incidents.`);
    } catch { setAnswer('The run stopped. See the failed step.'); }
    finally { setRunning(false); }
  };

  return (
    <div className="ar">
      <div className="ar-h">
        <div><b>Test run</b><small>What {agent} sees when it connects</small></div>
        <button onClick={run} disabled={running}>{running ? 'Running…' : steps.length ? 'Run again' : 'Run'}</button>
      </div>
      {steps.length === 0 ? (
        <p className="ar-empty">Run the same tool calls an agent makes, live against this server.</p>
      ) : (
        <ol className="ar-steps">
          {steps.map((s, i) => (
            <li key={i} className={s.state}>
              <span className="ar-ic" aria-hidden="true">{s.state === 'ok' ? '✓' : s.state === 'bad' ? '!' : ''}</span>
              <div>
                <div className="ar-t"><b>{s.title}</b><code>{s.tool}</code>{s.ms !== undefined && <small>{s.ms} ms</small>}</div>
                {s.out && <p>{s.out}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
      {answer && <div className="ar-answer"><small>{agent} would answer</small><p>{answer}</p></div>}
    </div>
  );
}
