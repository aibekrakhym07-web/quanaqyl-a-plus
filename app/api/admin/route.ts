// Mentor (admin) page API (prompt 2, item 9): students, progress, streak, freezes, task import.
import { requireAdmin, database, protect, payload, json, failure, ApiError, limitedBody } from '@/lib/server';
import { addFreeze, countStreak, dayKey } from '@/lib/kyomei';
import { importCsv } from '@/lib/task-import';

export async function GET() {
  try {
    await requireAdmin();
    const db = database();
    const [users, answers, blocks, freezes, tasks] = await db.batch([
      db.prepare("SELECT u.id, u.name, u.email, u.role, u.created_at AS createdAt, json_extract(p.data,'$.level') AS grade FROM users u LEFT JOIN profiles p ON p.user_id=u.id ORDER BY u.created_at DESC"),
      db.prepare('SELECT user_id AS userId, COUNT(*) AS answers, SUM(correct) AS correct, MAX(created_at) AS lastAt FROM run_answers GROUP BY user_id'),
      db.prepare("SELECT user_id AS userId, substr(key,7) AS day FROM awards WHERE key LIKE 'block:%'"),
      db.prepare('SELECT f.user_id AS userId, u.name, f.day, f.added_by AS addedBy, f.created_at AS createdAt FROM freezes f JOIN users u ON u.id=f.user_id ORDER BY f.created_at DESC'),
      db.prepare('SELECT section, COUNT(*) AS n FROM tasks GROUP BY section ORDER BY section'),
    ]);
    const stats = new Map((answers.results as any[]).map(r => [r.userId, r]));
    const done = new Map<string, Set<string>>(), frozen = new Map<string, Set<string>>();
    for (const r of blocks.results as any[]) (done.get(r.userId) ?? done.set(r.userId, new Set()).get(r.userId)!).add(r.day);
    for (const r of freezes.results as any[]) (frozen.get(r.userId) ?? frozen.set(r.userId, new Set()).get(r.userId)!).add(r.day);
    const today = dayKey(Date.now());
    const students = (users.results as any[]).map(u => {
      const s = stats.get(u.id), d = done.get(u.id) ?? new Set<string>();
      return { id: u.id, name: u.name, email: u.email, role: u.role, grade: u.grade, createdAt: u.createdAt,
        answers: s?.answers ?? 0, correct: s?.correct ?? 0, lastAt: s?.lastAt ?? null, blocks: d.size,
        todayDone: d.has(today), streak: countStreak(d, frozen.get(u.id) ?? new Set()) };
    });
    return json({ students, freezes: (freezes.results as any[]).slice(0, 200), tasks: tasks.results });
  } catch (e) { return failure(e); }
}

// POST {action:'freeze', userId, day} | {action:'import', csv}
export async function POST(req: Request) {
  try {
    protect(req);
    const admin = await requireAdmin();
    const contentType = req.headers.get('content-type') ?? '';
    if (contentType.startsWith('text/csv')) {
      const csv = new TextDecoder().decode(await limitedBody(req, 2_000_000));
      return json(await importCsv(csv));
    }
    const body = await payload(req);
    if (body.action === 'freeze') {
      const user = await database().prepare('SELECT id FROM users WHERE id=?').bind(String(body.userId ?? '')).first();
      if (!user) throw new ApiError('invalid_input');
      await addFreeze(String(body.userId), body.day, admin.email);
      return json({ ok: true });
    }
    throw new ApiError('invalid_input');
  } catch (e) { return failure(e); }
}
