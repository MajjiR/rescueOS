/** Is this page the public demo? Set by install() in ./backend before the dashboard is drawn. */
export const inDemo = () => typeof window !== 'undefined' && !!(window as unknown as { __demo?: boolean }).__demo;

/** Where "Contact our team" goes: an address, a form or a mailto: link. */
export const CONTACT = process.env.NEXT_PUBLIC_CONTACT_URL?.trim() || 'https://github.com/MajjiR/voicelink-os/issues/new?title=Install%20VoiceLink%20OS%20for%20our%20team';
