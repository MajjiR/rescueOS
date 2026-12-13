'use client';
// Downloads the operation as an Excel file: time sheet, events and messages.
import { useState } from 'react';

export default function ExportExcel({ code }: { code: string }) {
  const [state, setState] = useState<'ready' | 'busy' | 'failed'>('ready');
  const download = async () => {
    setState('busy');
    try {
      const r = await fetch(`/api/ops/${code}/excel`, { cache: 'no-store' });
      if (!r.ok) throw new Error();
      const url = URL.createObjectURL(await r.blob());
      const name = decodeURIComponent(r.headers.get('content-disposition')?.split("''")[1] ?? `${code}.xlsx`);
      Object.assign(document.createElement('a'), { href: url, download: name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setState('ready');
    } catch {
      setState('failed');
    }
  };
  return (
    <button className="pbtn soft small" disabled={state === 'busy'} onClick={() => void download()} title="Time sheet, events and messages, ready for a database">
      {state === 'failed' ? 'Export failed, try again' : 'Export Excel'}
    </button>
  );
}
