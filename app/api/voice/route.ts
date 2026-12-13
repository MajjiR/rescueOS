import { openaiOn } from '@/lib/openai';
import { sarvamOn } from '@/lib/sarvam';

export const dynamic = 'force-dynamic';

/** Which voice and understanding services are connected. */
export async function GET() {
  return Response.json({ sarvam: sarvamOn(), openai: openaiOn() });
}
