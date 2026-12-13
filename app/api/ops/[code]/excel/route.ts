import { operationSheet, sheetName, XLSX } from '@/lib/excel';
import { reportFacts } from '@/lib/report';
import { withOp } from '@/lib/store';

export const dynamic = 'force-dynamic';

/** The operation as an Excel file: the time sheet, events and messages. Nothing is changed. */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const op = (await withOp((await params).code, () => null))?.op;
  if (!op) return Response.json({ error: 'No operation with this code' }, { status: 404 });
  const facts = reportFacts(op);
  return new Response(operationSheet(op, facts), { headers: { 'content-type': XLSX, 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(sheetName(facts))}` } });
}
