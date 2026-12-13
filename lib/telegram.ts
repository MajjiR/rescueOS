// Telegram: one bot, set up once with TELEGRAM_BOT_TOKEN. The token stays on the server and is
// never logged; only Telegram's own description of a problem is passed on.
const token = () => (process.env.TELEGRAM_BOT_TOKEN ?? '').trim();
export const telegramReady = () => token().length > 0;

export type Chat = { id: number; title: string };

async function call<T>(method: string, body: object | FormData, again = true): Promise<T> {
  const form = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
      method: 'POST', body: form ? body : JSON.stringify(body), ...(form ? {} : { headers: { 'content-type': 'application/json' } }), signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Error('Telegram could not be reached. Check the internet connection.');
  }
  const j = (await res.json().catch(() => null)) as { ok: boolean; result: T; description?: string; parameters?: { retry_after?: number } } | null;
  const wait = j?.parameters?.retry_after;
  if (res.status === 429 && again && wait && wait <= 20) {
    await new Promise((r) => setTimeout(r, wait * 1000));
    return call(method, body, false);
  }
  if (!j?.ok) throw new Error(res.status === 401 || res.status === 404 ? 'Telegram does not accept the bot token. Copy it again from BotFather.' : j?.description ?? `Telegram answered ${res.status}`);
  return j.result;
}

type Update = { update_id: number; message?: { text?: string; chat: { id: number; title?: string; first_name?: string } } };
export type Said = { chat: Chat; command: 'start' | 'stop'; code: string | null };

// one reader for each server: Telegram hands every message out once
type State = { next: number; readAt: number; busy: boolean; bot: string | null; error: string | null };
const g = globalThis as unknown as { __telegram?: State };
const state = (g.__telegram ??= { next: 0, readAt: 0, busy: false, bot: null, error: null });
export const telegramState = () => ({ bot: state.bot, error: state.error });

/** Who has typed /start or /stop since the last look. Asks Telegram every two seconds at most. */
export async function listen(): Promise<Said[]> {
  if (!telegramReady() || state.busy || Date.now() - state.readAt < 2000) return [];
  state.busy = true;
  try {
    state.bot ??= (await call<{ username: string }>('getMe', {})).username;
    const list = await call<Update[]>('getUpdates', { offset: state.next, limit: 100, allowed_updates: ['message'] });
    state.next = Math.max(state.next, ...list.map((u) => u.update_id + 1));
    state.error = null;
    return list.flatMap(({ message: m }) => {
      const [, command, code] = /^\/(start|stop)(?:@\w+)?(?:\s+(\w{1,12}))?\s*$/i.exec(m?.text?.trim() ?? '') ?? [];
      return m && command ? [{ chat: { id: m.chat.id, title: (m.chat.title ?? m.chat.first_name ?? 'Somebody').slice(0, 60) }, command: command.toLowerCase() as Said['command'], code: code?.toUpperCase() ?? null }] : [];
    });
  } catch (e) {
    state.error = (e as Error).message;
    return [];
  } finally {
    state.busy = false;
    state.readAt = Date.now();
  }
}

export const sendText = (chat: number, text: string) => call('sendMessage', { chat_id: chat, text: text.slice(0, 4000), link_preview_options: { is_disabled: true } });

export function sendFile(chat: number, name: string, type: string, bytes: Uint8Array<ArrayBuffer>, caption: string) {
  const form = new FormData();
  form.append('chat_id', String(chat));
  form.append('caption', caption.slice(0, 1000));
  form.append('document', new Blob([bytes], { type }), name);
  return call('sendDocument', form);
}
