import { design, listTemplates, removeTemplate, saveTemplate } from '@/lib/my-templates';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET() {
  return Response.json(await listTemplates());
}

/** `{text}` suggests a template, `{save}` keeps one, `{remove}` deletes one by id. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { text?: unknown; save?: unknown; remove?: unknown } | null;
  if (typeof body?.remove === 'string') return Response.json({ ok: await removeTemplate(body.remove) });
  if (body?.save) {
    const saved = await saveTemplate(body.save);
    return saved ? Response.json(saved) : Response.json({ error: 'A template needs a name, a team and a widget' }, { status: 400 });
  }
  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 400) : '';
  if (!text) return Response.json({ error: 'type the kind of work' }, { status: 400 });
  return Response.json(await design(text));
}
