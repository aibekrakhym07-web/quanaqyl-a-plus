import { identity, protect, payload, json, failure } from '@/lib/server';
import { addFreeze, streakSummary } from '@/lib/kyomei';

// POST {day: "YYYY-MM-DD"} - the student freezes a day (prompt 2, item 8).
export async function POST(req: Request) {
  try {
    protect(req);
    const u = await identity();
    const body = await payload(req);
    await addFreeze(u.userId, body.day, 'self');
    return json({ nis: await streakSummary(u.userId) });
  } catch (e) { return failure(e); }
}
