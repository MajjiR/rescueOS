import { operationSheet, sheetName, XLSX } from '@/lib/excel';
import { reportFacts } from '@/lib/report';
import { withOp } from '@/lib/store';

export const dynamic = 'force-dynamic';

/** The operation as an Excel file: times and evaluation of every task. Nothing is changed. */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const facts = (await withOp((await params).code, (op) => reportFacts(op)))?.result;
  if (!facts) return Response.json({ error: 'No operation with this code' }, { status: 404 });
  return new Response(operationSheet(facts), { headers: { 'content-type': XLSX, 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(sheetName(facts))}` } });
}
