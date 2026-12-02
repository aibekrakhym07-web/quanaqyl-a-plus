import { identity, database, protect, payload, json, failure, ApiError } from '@/lib/server';
import { answerRun, currentRun, revealHelp, startBlock, startDiagnostic } from '@/lib/runs';

async function grade(userId: string) {
  const p = await database().prepare('SELECT data FROM profiles WHERE user_id=?').bind(userId).first<{ data: string }>();
  return Number(p ? JSON.parse(p.data).level : 9) || 9;
}
// GET ?id=<run> returns that run; without id - the active daily block, if any.
export async function GET(req: Request) {
  try { const u = await identity(); const id = new URL(req.url).searchParams.get('id') || undefined; return json({ run: await currentRun(u.userId, id) }); }
  catch (e) { return failure(e); }
}
export async function POST(req: Request) {
  try {
    protect(req);
    const u = await identity();
    const body = await payload(req);
    switch (body.action) {
      case 'startDiagnostic': return json({ run: await startDiagnostic(u.userId, String(body.section ?? ''), await grade(u.userId)) });
      case 'startBlock': return json({ run: await startBlock(u.userId, Number(body.size)) });
      case 'answer': return json(await answerRun(u.userId, String(body.runId ?? ''), body.value));
      case 'reveal': return json({ run: await revealHelp(u.userId, String(body.runId ?? ''), body.what) });
      default: throw new ApiError('invalid_input');
    }
  } catch (e) { return failure(e); }
}
