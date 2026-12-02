import { identity, json, failure } from '@/lib/server';
import { runHistory } from '@/lib/runs';
export async function GET() {
  try { const u = await identity(); return json({ history: await runHistory(u.userId) }); }
  catch (e) { return failure(e); }
}
