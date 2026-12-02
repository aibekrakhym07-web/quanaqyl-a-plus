import { identity, database, json, failure } from '@/lib/server';
import { programStatus } from '@/lib/runs';

async function grade(userId: string) {
  const p = await database().prepare('SELECT data FROM profiles WHERE user_id=?').bind(userId).first<{ data: string }>();
  return Number(p ? JSON.parse(p.data).level : 9) || 9;
}
export async function GET() {
  try { const u = await identity(); return json(await programStatus(u.userId, await grade(u.userId))); }
  catch (e) { return failure(e); }
}
