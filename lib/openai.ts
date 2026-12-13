// OpenAI on the server: the one place that calls it. Every answer comes back in a fixed JSON
// shape, and every caller has a fallback for when there is no key or the call fails.
// The key never leaves the server.

// either spelling works
const key = () => (process.env.OPENAI_API_KEY || process.env.OPEN_AI_API_KEY || '').trim();

export const openaiOn = () => key().length > 0;

/** quick: radio messages, where a person is waiting. deep: commands, the plan and the report. */
const MODEL = {
  quick: () => process.env.OPENAI_MODEL_QUICK?.trim() || 'gpt-6.2-sol',
  deep: () => process.env.OPENAI_MODEL_DEEP?.trim() || 'gpt-6.3-astra',
};

type Schema = Record<string, unknown>;
export const str = { type: 'string' } as const;
export const orNull = (type: string) => ({ type: [type, 'null'] });
export const oneOf = (values: readonly string[]) => ({ type: 'string', enum: values });
export const listOf = (items: Schema) => ({ type: 'array', items });
/** Strict answers need every property listed as required. */
export const shape = (properties: Record<string, Schema>): Schema => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });

/** Ask once. `rules` is the same every time, so OpenAI can cache it; `given` is what changes. */
export async function ask<T>(o: { model: keyof typeof MODEL; name: string; rules: string; given: string; schema: Schema; effort?: 'low' | 'medium'; ms: number }): Promise<T> {
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key()}` },
    body: JSON.stringify({
      model: MODEL[o.model](), store: false, reasoning: { effort: o.effort ?? 'low' }, max_output_tokens: 6000,
      input: [{ role: 'system', content: o.rules }, { role: 'user', content: o.given }],
      text: { format: { type: 'json_schema', name: o.name, strict: true, schema: o.schema } },
    }),
    signal: AbortSignal.timeout(o.ms),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${(await res.text()).replace(/sk-\S+/g, 'sk-…').slice(0, 200)}`);
  const out = (await res.json()) as { status: string; output: { type: string; content?: { type: string; text?: string }[] }[] };
  const text = out.output.filter((x) => x.type === 'message').flatMap((x) => x.content ?? []).find((c) => c.type === 'output_text')?.text;
  if (out.status !== 'completed' || !text) throw new Error(`OpenAI gave no answer (${out.status})`);
  return JSON.parse(text) as T;
}
