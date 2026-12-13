import { due, toAll } from '@/lib/connectors';
import { operationSheet, sheetName, XLSX } from '@/lib/excel';
import { reportFacts } from '@/lib/report';
import { snapshot, withOp } from '@/lib/store';
import { sendFile, sendText, telegramReady } from '@/lib/telegram';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const problem = (error: string, status = 400) => Response.json({ error }, { status });

/** Switch Telegram on or off for an operation, or send a test or the Excel sheet to its followers. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  if (!telegramReady()) return problem('TELEGRAM_BOT_TOKEN is not set');
  const code = (await params).code;
  const a = (await req.json().catch(() => null)) as { on?: unknown; send?: unknown } | null;
  if (typeof a?.on === 'boolean') {
    const on = a.on;
    const done = await withOp(code, (op) => {
      op.telegram = { people: [], told: [], last: null, ...op.telegram, on };
      if (on) due(op, snapshot(op, null, 'https')); // what is already there is not news
    });
    return done ? Response.json({ ok: true }) : problem('No operation with this code', 404);
  }
  if (a?.send !== 'test' && a?.send !== 'sheet') return problem('Nothing to do');
  const op = (await withOp(code, () => null))?.op;
  if (!op) return problem('No operation with this code', 404);
  const facts = reportFacts(op);
  const text = a.send === 'test' ? `${facts.name}\n\nThis is a test from VoiceLink OS.` : `${facts.name}: times and evaluation of ${facts.actions.length} ${facts.actions.length === 1 ? 'task' : 'tasks'}`;
  const bytes = a.send === 'sheet' ? operationSheet(op, facts) : null;
  const { sent, error } = await toAll(code, (chat) => (bytes ? sendFile(chat, sheetName(facts), XLSX, bytes, text) : sendText(chat, text)), text);
  return sent ? Response.json({ ok: true, sent }) : problem(error ?? 'Nobody follows yet. Open the bot and type /start.');
}
